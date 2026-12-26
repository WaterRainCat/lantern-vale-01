// Lantern Vale: an open-world valley you cross on foot, by lantern cart and by
// boat. This module owns the game state and loop — movement and driving, quests
// and dialogue, pickups, discovery, weather and the day-night cycle, and the
// ninety-second Lantern Fishing Derby at the harbour trophy board, the
// Lantern Workshop workbench where the vale's coins buy permanent upgrades,
// the Keeper's Garden where seeds grow into a harvest, and the eight
// Waystone Lanterns that carry the keeper between lit landmarks —
// while render.js draws the world and hud.js draws everything over it.
import { WORLD, DAY_SECONDS, WALK_SPEED, SPRINT_SPEED, CART_MAX_SPEED,
  BOAT_MAX_SPEED, INTERACT_RADIUS, FLARE_RADIUS } from './config.js';
import { buildScenery, collideWorld, findRoute, nearestRoadDistance, inLake, inPond, onBridge } from './world.js';
import { BALLOON_DOCK, BOARD_RADIUS, SKY_RINGS, RING_REWARD, makeBalloon,
  nearestSkyRing, inDeepWater, resolveLanding } from './balloon.js';
import { CHAPTERS, SHRINES, FIREFLY_SPOTS, GEAR_SPOTS, SHARD_SPOTS, objectiveTarget } from './quests.js';
import { VILLAGERS, makeVehicles, makeWisps, stepEntities } from './entities.js';
import { buildTerrain, drawWorld, darknessAt, landmarkNameAt } from './render.js';
import { FISHING_SPOTS, CAMPFIRES, ACHIEVEMENTS, rollFish, speciesById, speciesKnown, BITE_WINDOW } from './fishing.js';
import { drawQuestTracker, drawCompass, drawMinimap, drawBigMap, drawStatusBars,
  drawControlsHint, drawPrompt, drawDialogue, drawBanner, drawTitle, drawHelp, drawGuideCard,
  drawPause, drawVictory, drawJournal, drawCatchCard, drawFishingMeter, drawRaceHud,
  drawDerbyHud, drawWorkshop, drawWaystones, hitButton } from './hud.js';
import { DERBY_BOARD, DERBY_BOARD_RADIUS, DERBY_SECONDS, DERBY_PURSE,
  derbyPoints, derbyStandings, derbyRank, derbyMedal, formatDerbyTime } from './derby.js';
import { installInput, keys, moveAxis, wasPressed, endFrame, mouse } from './input.js';
import { ensureAudio, playPickup, playCoin, playFanfare, playFlare, playHurt,
  playTalk, playSplash, playBite, playCatch, playCook, playMeow, playDig, playCheckpoint,
  playFirework, playCraft, playWaystone, setEngine, toggleMute, isMuted } from './audio.js';
import { WORKSHOP, WORKSHOP_RADIUS, CRAFTS, craftById, hasCraft,
  craftsOwned } from './workshop.js';
import { NOTICE_BOARD, NOTICE_BOARD_RADIUS, COMMISSIONS, commissionById, nextCommission,
  acceptCommission, commissionProgress, commissionTask } from './commissions.js';
import { TREASURES, RACE_START, RACE_CHECKPOINTS, RACE_TIMEOUT, CHECKPOINT_RADIUS,
  RACE_START_RADIUS, CLUE_RADIUS, SENSE_RADIUS, SHARD_SENSE_RADIUS,
  makeMiso, nearestUndugTreasure, raceTarget, formatRaceTime, raceReward } from './adventure.js';
import { GARDEN, PLOTS, PLOT_RADIUS, CROPS, cropById, makeGardenPlots,
  emptyPlot, plotStage, secondsToRipe, stepGarden, ripeCount,
  sanitizeGarden } from './garden.js';
import { WAYSTONES, WAYSTONE_RADIUS, WAYSTONE_LIGHT_REWARD, waystoneById,
  isWaystoneLit, waystonesLitCount, sanitizeWaystones } from './waystones.js';
import { saveGame, loadGame, clearSave } from './save.js';
import { stageShot } from './shots.js';
import { clamp, distance } from './random.js';

const canvas = document.getElementById('game');
const g = canvas.getContext('2d');
const status = document.getElementById('status');
let width = 0, height = 0, dpr = 1;
function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth; height = window.innerHeight;
  canvas.width = width * dpr; canvas.height = height * dpr;
}
window.addEventListener('resize', resize);
resize();

const scenery = buildScenery();
buildTerrain(scenery);

function freshState() {
  return {
    screen: 'title', helpFrom: 'title', mapOpen: false, journalOpen: false,
    player: { x: 615, y: 1590, angle: -Math.PI / 2, facing: 1, moving: false },
    riding: null, vehicles: makeVehicles(),
    villagers: VILLAGERS.map((v) => ({ ...v })),
    wisps: makeWisps(),
    pickups: [
      ...SHARD_SPOTS.map(([x, y], i) => ({ kind: 'shard', id: `shard${i}`, x, y, taken: false })),
      ...FIREFLY_SPOTS.map(([x, y], i) => ({ kind: 'firefly', id: `fly${i}`, x, y, taken: false })),
      ...GEAR_SPOTS.map(([x, y], i) => ({ kind: 'gear', id: `gear${i}`, x, y, taken: false })),
    ],
    chapter: 0, coins: 0, shards: 0, fireflies: 0, gears: 0, shrinesLit: [],
    discovered: ['village'], hearts: 5, stamina: 1,
    dayPhase: 0.32, weather: 'petals', weatherTimer: 50,
    camX: 700, camY: 1520, zoom: 0.95, route: null, routeTimer: 0,
    dialogue: null, banner: null, bannerQueue: [], floaters: [], events: [],
    flareTimer: 0, flareCooldown: 0, hurtCooldown: 0, flash: 0,
    fishBag: [], fishCodex: {}, fishTotal: 0, mealsCooked: 0, mealBuff: 0,
    wispsScattered: 0, achievements: [], fishing: null, catchCard: null,
    balloon: makeBalloon(), flying: false, skyRings: [], flights: 0,
    miso: makeMiso(), misoPets: 0, treasuresDug: [], treasureClues: [],
    race: null, raceBest: null, racesFinished: 0,
    commissionsDone: [], activeCommission: null,
    derby: null, derbyBest: null, derbiesPlayed: 0, derbyWins: 0,
    derbyMedals: { gold: 0, silver: 0, bronze: 0 },
    fireworks: [], fireworkTimer: 4, fireworkCooldown: 0,
    crafts: [], tonicsDrunk: 0, workshopOpen: false, workshopNote: '',
    gardenPlots: makeGardenPlots(), gardenSeed: 0,
    cropsPlanted: 0, cropsHarvested: 0, cropKinds: [],
    waystonesLit: [], waystoneTravels: 0, waystoneOpen: null, waystoneNote: '',
    flareRadius: FLARE_RADIUS,
    hasCast: false, seenMap: false, guideRewarded: false, guideTimer: 0,
    playSeconds: 0, saveTimer: 0, prompt: '', nearPlace: 'village',
  };
}
let state = freshState();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(shot, state);

function persist() { if (!shot) saveGame(state); }
function announce(message) { status.textContent = message; }
// Banners queue instead of overwriting: boarding the balloon raises the
// controls banner and the First Flight honour in the same breath, and the
// twelfth sky ring raises its banner and Keeper of the Sky together — with
// a single slot the honour always buried the message that came first, which
// for a first flight was the steering instructions. First raised, first
// shown; a banner raised while another is nearly done replaces it as before.
function banner(icon, title, sub = '') {
  const next = { icon, title, sub, life: 3.4 };
  if (!shot && state.banner && state.banner.life > 0.5) {
    if (state.bannerQueue.length < 4) state.bannerQueue.push(next);
    return;
  }
  state.banner = next;
}
function floater(x, y, text) { state.floaters.push({ x, y, text, life: 1.6 }); }

function advanceChapter() {
  const chapter = CHAPTERS[state.chapter];
  if (chapter) {
    state.coins += chapter.reward;
    floater(state.player.x, state.player.y - 110, `+${chapter.reward} 🪙`);
  }
  state.chapter += 1;
  playFanfare();
  const next = CHAPTERS[state.chapter];
  if (next) banner('📜', next.title, 'Follow the gold route');
  state.routeTimer = 0;
  persist();
}

function talkTo(villager) {
  playTalk();
  const chapter = state.chapter;
  const say = (line) => { state.dialogue = { name: villager.name, line }; };
  if (villager.id === 'elder' && chapter === 0) {
    say('The festival lanterns went dark, keeper. Gather 5 fireflies in Pinewood Hollow, north of here — and mind, the balloon east of the village flies if your paws tire (G).');
    advanceChapter(); return;
  }
  if (villager.id === 'elder' && chapter === 1 && state.fireflies >= 5) {
    say('Beautiful! Now carry this parcel across the lake bridge to Keeper June at the lighthouse.');
    advanceChapter(); return;
  }
  if (villager.id === 'keeper' && chapter === 2) {
    say('The parcel — just in time! Word is the windmill stopped. Miller Bram needs his gears found.');
    advanceChapter(); return;
  }
  if (villager.id === 'miller' && chapter === 3 && state.gears >= 3) {
    say('All three gears! She turns again. Now relight the three shrines, keeper — Sakura first.');
    advanceChapter(); return;
  }
  if (villager.id === 'elder' && chapter === 5) {
    say('Every shrine burns again. Keeper… light the great lantern. The festival begins!');
    state.coins += CHAPTERS[5].reward;
    state.chapter = 6;
    state.screen = 'victory';
    playFanfare();
    persist();
    return;
  }
  // Chapter business first (above); a commission hand-in comes next, before
  // the villager's everyday lines.
  if (commissionTalk(villager)) return;
  villager.lineIndex = ((villager.lineIndex || 0) + 1) % villager.lines.length;
  say(villager.lines[villager.lineIndex]);
}

function lightShrine(shrine) {
  if (state.shrinesLit.includes(shrine.id)) {
    state.dialogue = { name: shrine.name, line: 'The lantern burns steady and warm.' };
    return;
  }
  if (state.chapter !== 4) {
    state.dialogue = { name: shrine.name, line: 'A dark shrine lantern. It waits for the keeper’s quest.' };
    return;
  }
  state.shrinesLit.push(shrine.id);
  playFanfare();
  floater(shrine.x, shrine.y - 130, '🏮 Shrine lit!');
  banner('🏮', `${shrine.name} relit`, `${state.shrinesLit.length} of 3 shrines burning`);
  if (state.shrinesLit.length >= 3) advanceChapter();
  persist();
}

// ---- fishing, cooking and the journal ---------------------------------------
function duskAt(dayPhase) {
  // Dusk only (dayPhase 0.5), not dawn: the Golden Lanternfish "only rises
  // at dusk", so the band is centred on sunset with the same width the old
  // |sin| formula gave it — but dawn (0) now scores 0 instead of 1.
  const away = Math.min(Math.abs(dayPhase - 0.5), 1 - Math.abs(dayPhase - 0.5));
  return clamp(1 - away * Math.PI * 2 * 2.4, 0, 1);
}
function checkAchievements() {
  if (shot) return;
  for (const honour of ACHIEVEMENTS) {
    if (state.achievements.includes(honour.id) || !honour.check(state)) continue;
    state.achievements.push(honour.id);
    state.coins += honour.reward;
    banner(honour.icon, `Honour: ${honour.name}`, `${honour.detail} · +${honour.reward} 🪙`);
    playFanfare();
    persist();
  }
}
function nearestFishingSpot() {
  let best = null;
  for (const spot of FISHING_SPOTS) {
    const d = distance(state.player.x, state.player.y, spot.x, spot.y);
    if (d < 128 && (!best || d < best.d)) best = { spot, d };
  }
  return best?.spot || null;
}
function nearestCampfire() {
  let best = null;
  for (const fire of CAMPFIRES) {
    const d = distance(state.player.x, state.player.y, fire.x, fire.y);
    if (d < 118 && (!best || d < best.d)) best = { fire, d };
  }
  return best?.fire || null;
}
function castWait() {
  const eager = duskAt(state.dayPhase) > 0.4 || darknessAt(state.dayPhase) > 0.42;
  // Rain stirs the water and the fish bite sooner — weather you can plan
  // a derby around, not just look at.
  const rain = state.weather === 'rain' ? 0.62 : 1;
  return (1.7 + Math.random() * 2.6) * (eager ? 0.72 : 1) * rain;
}
function startFishing(spot) {
  state.hasCast = true;
  state.fishing = { spotId: spot.id, spotName: spot.name, phase: 'waiting', timer: castWait() };
  state.player.facing = spot.castX >= state.player.x ? 1 : -1;
  state.player.angle = Math.atan2(spot.castY - state.player.y, spot.castX - state.player.x);
  playSplash();
  announce(`You cast your line at ${spot.name}. Press Q when a fish bites.`);
}
function landFish(spot) {
  const species = rollFish(spot, darknessAt(state.dayPhase), duskAt(state.dayPhase),
    Math.random, state.weather);
  const isNew = !(state.fishCodex[species.id] > 0);
  state.fishCodex[species.id] = (state.fishCodex[species.id] || 0) + 1;
  state.fishBag.push(species.id);
  state.fishTotal += 1;
  // The workshop's Golden Hook pays half as much again per fish.
  const bounty = hasCraft(state, 'hook')
    ? Math.round(species.value * 1.5) : species.value;
  state.coins += bounty;
  // In a derby every landed fish scores: rarity points, a combo streak
  // bonus, a new-species bonus, and half as much again in the rain.
  let derbyNote = '';
  if (state.derby) {
    state.derby.combo += 1;
    state.derby.catches += 1;
    const pts = derbyPoints(species,
      { combo: state.derby.combo, isNew, weather: state.weather });
    state.derby.score += pts.total;
    const rank = derbyRank(state.derby.score, DERBY_SECONDS - state.derby.timeLeft);
    derbyNote = ` · 🏆 +${pts.total} pts${pts.rain ? ' (rain ×1.5)' : ''}` +
      `${state.derby.combo > 1 ? ` · combo ×${state.derby.combo}` : ''} · #${rank}`;
    floater(spot.castX, spot.castY - 118, `🏆 +${pts.total} pts`);
  }
  state.catchCard = {
    icon: species.icon, life: 3.6,
    title: `${isNew ? 'New species! ' : ''}${species.name}`,
    sub: `${species.rarity} · +${bounty} 🪙 bounty${bounty !== species.value ? ' (🎣 golden hook)' : ''} · journal ${speciesKnown(state)}/8${derbyNote}`,
  };
  floater(spot.castX, spot.castY - 70, `${species.icon} ${species.name}!`);
  playCatch();
  announce(`You caught a ${species.name}. It is in your bag; cook it at a campfire.` +
    (derbyNote ? ` Derby score ${state.derby.score}, ${formatDerbyTime(state.derby.timeLeft)} left.` : ''));
  checkAchievements();
  persist();
}
function reelIn() {
  const spot = FISHING_SPOTS.find((s) => s.id === state.fishing.spotId);
  const phase = state.fishing.phase;
  state.fishing = null;
  if (phase === 'bite' && spot) landFish(spot);
  else {
    // Reeling in early breaks a derby combo streak.
    if (state.derby && state.derby.combo > 0) {
      state.derby.combo = 0;
      floater(state.player.x, state.player.y - 148, '🏆 Combo lost');
    }
    playSplash();
    floater(state.player.x, state.player.y - 110, '🎣 Reeled in — nothing yet');
  }
}
function stepFishing(dt) {
  if (!state.fishing || shot) return;
  const [ax, ay] = moveAxis();
  if (ax || ay) { // walking away reels the line in
    state.fishing = null;
    // Walking away breaks a derby combo streak, just like reeling in
    // early or slipping a bite.
    if (state.derby && state.derby.combo > 0) {
      state.derby.combo = 0;
      floater(state.player.x, state.player.y - 148, '🏆 Combo lost');
    }
    floater(state.player.x, state.player.y - 110, '🎣 Line reeled in');
    return;
  }
  state.fishing.timer -= dt;
  if (state.fishing.timer > 0) return;
  if (state.fishing.phase === 'waiting') {
    state.fishing.phase = 'bite';
    // The Golden Hook keeps a bite on the line half as long again.
    state.fishing.timer = BITE_WINDOW * (hasCraft(state, 'hook') ? 1.5 : 1);
    playBite();
    announce('A bite! Press Q to reel it in.');
  } else {
    // It slipped the hook — the cast stays out for another try, and a
    // derby combo streak ends with the splash.
    const spot = FISHING_SPOTS.find((s) => s.id === state.fishing.spotId);
    if (spot) floater(spot.castX, spot.castY - 64, '💦 It slipped away…');
    if (state.derby && state.derby.combo > 0) {
      state.derby.combo = 0;
      floater(state.player.x, state.player.y - 148, '🏆 Combo lost');
    }
    playSplash();
    state.fishing.phase = 'waiting';
    state.fishing.timer = castWait();
  }
}
function cookMeal(fire) {
  if (!state.fishBag.length) {
    state.dialogue = { name: fire.name,
      line: 'A warm campfire and an empty bag. Cast a line at a 🎣 bank first (Q).' };
    return;
  }
  const species = speciesById(state.fishBag.shift());
  state.mealsCooked += 1;
  state.hearts = Math.min(5, state.hearts + 2);
  state.stamina = 1;
  // The Keeper's Satchel keeps a meal working twice as long.
  const mealSeconds = hasCraft(state, 'satchel') ? 90 : 45;
  state.mealBuff = mealSeconds;
  state.catchCard = {
    icon: '🍲', life: 3.6,
    title: `Cooked ${species.name}`,
    sub: `Hearts mended · stamina full · paws quickened for ${mealSeconds}s`,
  };
  floater(fire.x, fire.y - 120, '🍲 Warm meal!');
  playCook();
  announce(`You cook the ${species.name}. Hearts mended and paws quickened.`);
  checkAchievements();
  persist();
}

// ---- the Lantern Fishing Derby ----------------------------------------------
/**
 * E at the harbour trophy board: start a ninety-second derby, or read the
 * live standings while one is running. Free to enter, any bank in the vale
 * scores, and the clock runs wherever you fish — travelling to a better
 * bank is part of the strategy.
 */
function useDerbyBoard() {
  if (state.derby) {
    const rows = derbyStandings(state.derby.score,
      DERBY_SECONDS - state.derby.timeLeft);
    state.dialogue = { name: '🏆 Lantern Fishing Derby',
      // Dialogue lines do not wrap, so the standings stay one short line.
      line: rows.map((r, i) => `${i + 1} ${r.you ? 'You' : r.name.split(' ')[0]} ${r.score}`)
        .join(' · ') + ` · ${formatDerbyTime(state.derby.timeLeft)} left — cast (Q)!` };
    return;
  }
  if (state.race) {
    banner('🏆', 'Lantern Fishing Derby',
      'Finish or call off the cart time trial first');
    return;
  }
  state.derby = { timeLeft: DERBY_SECONDS, score: 0, catches: 0, combo: 0 };
  state.fishing = null;
  playFanfare();
  banner('🏆', 'Lantern Fishing Derby!',
    `90 seconds · any 🎣 bank scores · beat Pip, June & Rosa` +
    `${state.weather === 'rain' ? ' · 🌧️ rain: points ×1.5!' : ''}`);
  announce('The fishing derby starts. Ninety seconds: catch fish at any bank. ' +
    'Rare fish, combo streaks and new species score most; rain pays half as much again. ' +
    'Esc calls the derby off.');
}
function cancelDerby(reason) {
  if (!state.derby) return;
  state.derby = null;
  state.fishing = null;
  banner('🏆', 'Derby called off', reason);
  announce(`Fishing derby called off: ${reason}`);
}
function finishDerby() {
  const derby = state.derby;
  state.derby = null;
  state.fishing = null;
  const rank = derbyRank(derby.score, DERBY_SECONDS);
  const medal = derbyMedal(derby.score);
  const purse = DERBY_PURSE[rank - 1] || 0;
  const isBest = state.derbyBest == null || derby.score > state.derbyBest;
  if (isBest) state.derbyBest = derby.score;
  state.derbiesPlayed += 1;
  if (rank === 1) state.derbyWins += 1;
  if (medal) state.derbyMedals[medal.id] += 1;
  state.coins += purse;
  playFanfare();
  const rows = derbyStandings(derby.score, DERBY_SECONDS);
  state.catchCard = {
    icon: medal ? medal.icon : '🏆', life: 5,
    title: `Derby finished — #${rank} of 4 · ${derby.score} pts${medal ? ` · ${medal.name}!` : ''}`,
    sub: `${derby.catches} fish · +${purse} 🪙 purse · best ${state.derbyBest}` +
      `${isBest ? ' (new best!)' : ''} · ${rows.map((r) => `${r.you ? 'You' : r.name.split(' ')[0]} ${r.score}`).join(' · ')}`,
  };
  floater(DERBY_BOARD.x, DERBY_BOARD.y - 190,
    `🏆 #${rank} · ${derby.score} pts +${purse} 🪙`);
  if (rank === 1 || medal?.id === 'gold') {
    launchFireworks(state.player.x, state.player.y, 6);
  }
  announce(`The derby ends. You finish number ${rank} of 4 with ${derby.score} points` +
    `${medal ? ` and a ${medal.name.toLowerCase()} medal` : ''}, earning ${purse} coins. ` +
    `Your best derby score is ${state.derbyBest}.`);
  checkAchievements();
  persist();
}
function stepDerby(dt) {
  if (!state.derby || shot) return;
  state.derby.timeLeft -= dt;
  if (state.derby.timeLeft <= 0) finishDerby();
}

// ---- the Lantern Workshop ---------------------------------------------------
/** E at the workbench: open the craft panel (Esc / E closes it again). */
function useWorkshop() {
  state.workshopOpen = true;
  state.workshopNote = craftsOwned(state) >= 6
    ? 'Every upgrade crafted — the tonic is always on, keeper.'
    : 'Keys 1–7 or click a row to craft. Esc to step away.';
  playTalk();
  announce(`The Lantern Workshop. You have ${state.coins} coins and ` +
    `${craftsOwned(state)} of 6 upgrades crafted. Press 1 to 7 to craft, Esc to close.`);
}

/**
 * Craft one row of the bench. Permanent upgrades are bought once and change
 * the keeper for good; the tonic is drunk on the spot. A refusal (already
 * crafted, or not enough coins) only changes the panel note — coins are
 * never spent on a craft that did not happen.
 */
function buyCraft(craft) {
  if (!craft) return;
  if (!craft.repeatable && hasCraft(state, craft.id)) {
    state.workshopNote = `${craft.icon} ${craft.name} is already yours.`;
    announce(state.workshopNote);
    return;
  }
  if (state.coins < craft.price) {
    state.workshopNote = `Not enough coins for ${craft.name} — ` +
      `${craft.price - state.coins} 🪙 short. Commissions, the derby and treasure pay.`;
    playSplash();
    announce(state.workshopNote);
    return;
  }
  state.coins -= craft.price;
  if (craft.repeatable) {
    state.tonicsDrunk += 1;
    state.hearts = 5;
    state.stamina = 1;
    state.mealBuff = Math.max(state.mealBuff, 60);
  } else {
    state.crafts.push(craft.id);
  }
  playCraft();
  state.workshopNote = `${craft.icon} ${craft.done}`;
  floater(WORKSHOP.x, WORKSHOP.y - 190,
    `${craft.icon} ${craft.name} −${craft.price} 🪙`);
  // Honours first, so the coin count announced includes any honour purse.
  checkAchievements();
  announce(`Crafted ${craft.name} for ${craft.price} coins. ${craft.done} ` +
    `${state.coins} coins left, ${craftsOwned(state)} of 6 upgrades crafted.`);
  persist();
}

// ---- Miso, buried treasure and the cart time trial --------------------------
function petMiso() {
  const miso = state.miso;
  if (miso.petCooldown > 0) return;
  miso.petCooldown = 0.9;
  state.misoPets += 1;
  miso.bubble = '喵~ ♥';
  miso.bubbleTimer = 1.6;
  // A burst of little hearts that drift up and fade (drawn in render.js).
  for (let i = 0; i < 7; i += 1) {
    miso.hearts.push({
      x: miso.x + (Math.random() - 0.5) * 44, y: miso.y - 44 - Math.random() * 18,
      vx: (Math.random() - 0.5) * 26, life: 1.1 + Math.random() * 0.7,
    });
  }
  playMeow();
  floater(miso.x, miso.y - 96, '🐱 Miso purrs');
  announce('You pet Miso. She purrs happily.');
  checkAchievements();
  persist();
}

function digTreasure(treasure) {
  if (state.treasuresDug.includes(treasure.id)) return;
  state.treasuresDug.push(treasure.id);
  if (!state.treasureClues.includes(treasure.id)) state.treasureClues.push(treasure.id);
  state.coins += treasure.coins;
  let extra = '';
  if (treasure.bonus === 'hearts') state.hearts = 5;
  // The Keeper's Satchel keeps a meal working twice as long, dug up or cooked.
  else if (treasure.bonus === 'meal') { state.mealBuff = hasCraft(state, 'satchel') ? 90 : 45; state.stamina = 1; }
  else if (treasure.bonus === 'koi') state.fishBag.push('koi');
  if (treasure.bonusText) extra = ` · ${treasure.bonusText}`;
  playDig();
  state.catchCard = {
    icon: '💰', life: 3.8,
    title: `${treasure.name} dug up!`,
    sub: `+${treasure.coins} 🪙${extra} · treasure ${state.treasuresDug.length}/10`,
  };
  floater(treasure.x, treasure.y - 90, `💰 +${treasure.coins} 🪙`);
  state.miso.bubble = '喵! ♥';
  state.miso.bubbleTimer = 1.8;
  announce(`You dig up the ${treasure.name}: ${treasure.coins} coins${extra}. ` +
    `${state.treasuresDug.length} of 10 treasures found.`);
  checkAchievements();
  persist();
}

function startRace() {
  if (state.race) return;
  if (state.derby) {
    banner('🏁', 'Lantern Cart Time Trial',
      'The fishing derby clock is running — Esc calls it off');
    announce('Finish or call off the fishing derby before starting the time trial.');
    return;
  }
  // Cart only: on foot, in the boat or in the balloon the flags just explain
  // themselves — the trial never starts (and stepRace never advances it)
  // without a cart under the keeper.
  if (state.riding?.kind !== 'cart') {
    banner('🏁', 'Lantern Cart Time Trial',
      'Hop in a cart first (F), then press E at the flags');
    announce('The time trial is for carts. Hop in a cart, then press E at the flags.');
    return;
  }
  state.race = { next: 0, time: 0 };
  state.fishing = null;
  playCheckpoint();
  banner('🏁', 'Lantern Cart Time Trial',
    `8 checkpoints, then the flags · best ${formatRaceTime(state.raceBest)} · hopping out cancels`);
  announce('The time trial starts. Drive through the eight checkpoint pillars, then back to the flags. Hopping out of the cart cancels the trial.');
}
function cancelRace(reason) {
  if (!state.race) return;
  state.race = null;
  banner('🏁', 'Time trial called off', reason);
  announce(`Time trial called off: ${reason}`);
}
function finishRace() {
  const seconds = state.race.time;
  const reward = raceReward(seconds);
  const isBest = state.raceBest == null || seconds < state.raceBest;
  if (isBest) state.raceBest = seconds;
  state.racesFinished += 1;
  state.coins += reward;
  state.race = null;
  playFanfare();
  state.catchCard = {
    icon: '🏁', life: 4.2,
    title: `Time trial finished — ${formatRaceTime(seconds)}${isBest ? ' · new best!' : ''}`,
    sub: `+${reward} 🪙 · best ${formatRaceTime(state.raceBest)} · ${state.racesFinished} finish${state.racesFinished === 1 ? '' : 'es'}`,
  };
  floater(RACE_START.x, RACE_START.y - 130, `🏁 ${formatRaceTime(seconds)} +${reward} 🪙`);
  announce(`You finish the time trial in ${formatRaceTime(seconds)} and earn ${reward} coins.`);
  checkAchievements();
  persist();
}
function stepRace(dt) {
  const race = state.race;
  if (!race || shot) return;
  // Leaving the cart ends the run (toggleRide cancels on the way out; this
  // covers every other path), so checkpoints can only ever be claimed by
  // driving through them — never on foot or from the balloon.
  if (state.riding?.kind !== 'cart') {
    cancelRace('You left the cart — the trial is called off');
    return;
  }
  race.time += dt;
  if (race.time > RACE_TIMEOUT) {
    cancelRace('Out of time — the flags will wait for another run');
    return;
  }
  const target = raceTarget(race);
  const d = distance(state.player.x, state.player.y, target.x, target.y);
  if (d > CHECKPOINT_RADIUS) return;
  if (target.finish) { finishRace(); return; }
  race.next += 1;
  const last = race.next >= RACE_CHECKPOINTS.length;
  playCheckpoint(last);
  floater(target.x, target.y - 150,
    last ? '🏁 Last checkpoint — home to the flags!' : `🏁 ${race.next}/8 · ${target.name}`);
  announce(last
    ? 'Last checkpoint. Race back to the finish flags in Lantern Village.'
    : `Checkpoint ${race.next} of 8: ${target.name}.`);
}

// ---- notice-board commissions and festival fireworks ------------------------
const FIREWORK_COLOURS = ['#ffcf5c', '#ef7aa0', '#2ec4b6', '#a0e6ff', '#ffb347', '#cdb4db'];
/** A burst of sparks over (x, y): a ring of falling, fading trails. */
function launchFireworks(x, y, bursts = 3) {
  for (let b = 0; b < bursts; b += 1) {
    const cx = x + (Math.random() - 0.5) * 320;
    const cy = y - 300 - Math.random() * 130;
    const colour = FIREWORK_COLOURS[Math.floor(Math.random() * FIREWORK_COLOURS.length)];
    for (let i = 0; i < 42; i += 1) {
      const a = (i / 42) * Math.PI * 2 + Math.random() * 0.12;
      const speed = 120 + Math.random() * 150;
      state.fireworks.push({
        x: cx, y: cy, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 26,
        life: 1.5 + Math.random() * 0.9, maxLife: 2.2, colour,
        size: 2.6 + Math.random() * 2.4,
      });
    }
  }
  // Cap the particle count so repeated celebrations never bog the frame down.
  if (state.fireworks.length > 900) {
    state.fireworks.splice(0, state.fireworks.length - 900);
  }
  playFirework();
}
function stepFireworks(dt) {
  state.fireworkCooldown = Math.max(0, state.fireworkCooldown - dt);
  state.fireworks = state.fireworks.filter((p) => (p.life -= dt) > 0);
  for (const p of state.fireworks) {
    p.vy += 128 * dt;              // sparks arc and fall
    p.vx *= 1 - 0.55 * dt;         // and slow as they drift
    p.vy *= 1 - 0.28 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  // Once the great lantern burns again, the village celebrates at dusk and
  // after dark: a slow, occasional show over the plaza. Only while actually
  // playing — never behind the title, pause, help or victory screens, where
  // the launch (and its sound) would fire unseen. Existing sparks still
  // finish falling above; the timer simply holds until play resumes.
  if (state.screen === 'play' && state.chapter >= 6 && darknessAt(state.dayPhase) > 0.24) {
    state.fireworkTimer -= dt;
    if (state.fireworkTimer <= 0) {
      state.fireworkTimer = 6.5 + Math.random() * 4;
      launchFireworks(700, 1520, 2);
    }
  }
}

function completeCommission(commission) {
  state.activeCommission = null;
  if (!state.commissionsDone.includes(commission.id)) {
    state.commissionsDone.push(commission.id);
  }
  state.coins += commission.reward;
  const done = state.commissionsDone.length;
  const allDone = done >= COMMISSIONS.length;
  playFanfare();
  state.catchCard = {
    icon: commission.icon, life: 4.2,
    title: `Commission done: ${commission.title}`,
    sub: allDone
      ? `+${commission.reward} 🪙 · all 6 commissions — the board launches fireworks now (E)`
      : `+${commission.reward} 🪙 · commissions ${done}/6 · next note on the 📌 board`,
  };
  floater(state.player.x, state.player.y - 130,
    `${commission.icon} +${commission.reward} 🪙`);
  launchFireworks(state.player.x, state.player.y, allDone ? 8 : 3);
  announce(`Commission complete: ${commission.title}. You earn ${commission.reward} coins. ` +
    `${done} of 6 commissions done.`);
  checkAchievements();
  persist();
}

/** E at the notice board: take the next note, report back, or celebrate. */
function useNoticeBoard() {
  const progress = commissionProgress(state);
  if (progress) {
    const { commission, done, goal, ready } = progress;
    if (!commission.recipient && ready) { completeCommission(commission); return; }
    state.dialogue = { name: '📌 Festival Notice Board',
      // Dialogue lines do not wrap, so the reminder stays one short line:
      // the task itself, with the count tacked on.
      line: commission.counter && !ready
        ? `${commissionTask(commission, goal)} (${done}/${goal} so far).`
        : `${commissionTask(commission, goal)}.` };
    return;
  }
  const next = nextCommission(state);
  if (!next) {
    // Every commission done: the board becomes the village firework mortar.
    if (state.fireworkCooldown > 0) return;
    state.fireworkCooldown = 2.5;
    launchFireworks(NOTICE_BOARD.x, NOTICE_BOARD.y, 6);
    banner('🎆', 'Festival fireworks!', 'Every commission done — the vale celebrates');
    announce('You launch the festival fireworks over Lantern Village.');
    return;
  }
  state.activeCommission = acceptCommission(state, next);
  playTalk();
  const accepted = commissionProgress(state);
  // Wording follows the accepted (possibly capped) goal, not the nominal
  // board text, so the card agrees with the tracker from the first minute.
  const task = commissionTask(next, accepted.goal);
  state.catchCard = {
    icon: '📌', life: 4.4,
    title: `Commission: ${next.title}`,
    sub: `${task} · +${next.reward} 🪙 on hand-in`,
  };
  if (next.counter && accepted.goal === 0) {
    banner('📌', 'Already done!', 'Report back to the board to tick it off');
  }
  announce(`You take the commission "${next.title}": ${task}. ` +
    `It pays ${next.reward} coins.`);
  persist();
}

/**
 * Talking to a commission's recipient hands it in (or reminds you what is
 * still missing). Returns true when the commission owned the conversation,
 * so the villager's rotating lines stay out of the way.
 */
function commissionTalk(villager) {
  const progress = commissionProgress(state);
  if (!progress || progress.commission.recipient !== villager.id) return false;
  const { commission, done, goal, ready } = progress;
  if (ready) {
    state.dialogue = { name: villager.name, line: commission.thanks };
    completeCommission(commission);
  } else {
    state.dialogue = { name: villager.name,
      line: `${commissionTask(commission, goal)} (${done}/${goal} so far).` };
  }
  return true;
}

/**
 * Miso trots after the keeper with a springy follow, rides along in the cart
 * and balloon, and her nose does the treasure hunting: a clue lands on the
 * map from CLUE_RADIUS, an excited bubble pops up inside SENSE_RADIUS of a
 * cache or a hidden star shard.
 */
function stepMiso(dt) {
  const miso = state.miso, p = state.player;
  miso.petCooldown = Math.max(0, miso.petCooldown - dt);
  miso.bubbleTimer = Math.max(0, miso.bubbleTimer - dt);
  if (miso.bubbleTimer <= 0) miso.bubble = '';
  miso.hearts = miso.hearts.filter((h) => (h.life -= dt) > 0);
  for (const h of miso.hearts) { h.x += h.vx * dt; h.y -= 44 * dt; }
  if (shot) return;
  if (state.riding || state.flying) {
    // Riding shotgun: Miso sits beside the keeper and enjoys the view.
    miso.x = p.x + 30; miso.y = p.y + 14;
    miso.vx = 0; miso.vy = 0; miso.moving = false;
    miso.facing = p.facing || 1;
  } else {
    const tx = p.x - p.facing * 62, ty = p.y + 26;
    const d = distance(miso.x, miso.y, tx, ty);
    if (d > 760) {
      // Left far behind (a collapse, a long balloon hop): she finds her way.
      miso.x = tx; miso.y = ty; miso.vx = 0; miso.vy = 0;
    } else if (d > 14) {
      // Spring toward the follow spot, faster the farther she falls behind,
      // so she ambles at a walk and bounds along at a sprint.
      const speed = clamp(120 + d * 1.9, 0, 560);
      const ease = Math.min(1, dt * 5);
      miso.vx += (((tx - miso.x) / d) * speed - miso.vx) * ease;
      miso.vy += (((ty - miso.y) / d) * speed - miso.vy) * ease;
      [miso.x, miso.y] = collideWorld(miso.x + miso.vx * dt, miso.y + miso.vy * dt,
        12, scenery.props, 'foot');
      if (Math.abs(miso.vx) > 18) miso.facing = miso.vx >= 0 ? 1 : -1;
    } else {
      miso.vx *= 0.8; miso.vy *= 0.8;
    }
    miso.moving = Math.hypot(miso.vx, miso.vy) > 46;
  }
  // The nose: clues first, then the excited bubble near something hidden.
  // It stays quiet until the Elder's request is underway, so a brand-new
  // keeper's first minute belongs to the quest, not a treasure clue.
  miso.senseTimer -= dt;
  const noseAwake = state.chapter >= 1;
  const nearTreasure = noseAwake ? nearestUndugTreasure(state) : null;
  if (nearTreasure && nearTreasure.d < CLUE_RADIUS &&
      !state.treasureClues.includes(nearTreasure.treasure.id)) {
    state.treasureClues.push(nearTreasure.treasure.id);
    floater(p.x, p.y - 118, '🐱 Miso found a treasure clue — ? on the map (M)');
    miso.bubble = '! 喵';
    miso.bubbleTimer = 2.2;
    playMeow();
    announce('Miso smells buried treasure nearby. A ? clue is marked on your map.');
    persist();
  }
  if (miso.senseTimer <= 0) {
    miso.senseTimer = 0.4;
    const shardNear = noseAwake && state.pickups.some((item) => item.kind === 'shard' && !item.taken &&
      distance(p.x, p.y, item.x, item.y) < SHARD_SENSE_RADIUS);
    if ((nearTreasure && nearTreasure.d < SENSE_RADIUS) || shardNear) {
      if (!miso.bubble) {
        miso.bubble = nearTreasure && nearTreasure.d < SENSE_RADIUS ? '! 喵' : '! 💎';
        miso.bubbleTimer = 1.5;
      }
    }
  }
}

// ---- the Keeper's Garden ----------------------------------------------------
// E on a bed does the obvious thing: plant the selected seed (R cycles it),
// water a dry growing crop, or harvest a ripe one for coins. Rain waters
// every bed and grows them fastest, so a shower is a gardener's friend too.
function useGardenPlot(index) {
  const plot = state.gardenPlots[index];
  const bed = PLOTS[index];
  const crop = cropById(plot.crop);
  if (!crop) {
    const seed = CROPS[state.gardenSeed] || CROPS[0];
    if (state.coins < seed.seed) {
      floater(bed.x, bed.y - 90,
        `${seed.icon} ${seed.name} seeds cost ${seed.seed} 🪙 — you have ${state.coins}`);
      playSplash();
      announce(`Not enough coins for ${seed.name} seeds. Press R for a cheaper seed.`);
      return;
    }
    state.coins -= seed.seed;
    state.gardenPlots[index] = { crop: seed.id, growth: 0,
      watered: state.weather === 'rain', notified: false };
    state.cropsPlanted += 1;
    playDig();
    floater(bed.x, bed.y - 90, `${seed.icon} ${seed.name} planted · −${seed.seed} 🪙`);
    announce(`${seed.name} planted. ${state.weather === 'rain'
      ? 'The rain is already watering it.' : 'Press E again to water it — watered crops grow 1.7× faster.'}`);
    persist();
    return;
  }
  if (plotStage(plot) === 3) {
    state.gardenPlots[index] = emptyPlot();
    state.coins += crop.sell;
    state.cropsHarvested += 1;
    if (!state.cropKinds.includes(crop.id)) state.cropKinds.push(crop.id);
    state.stamina = 1;
    playCatch();
    floater(bed.x, bed.y - 100, `${crop.icon} ${crop.name} harvested +${crop.sell} 🪙`);
    state.catchCard = { icon: crop.icon, life: 3.6,
      title: `${crop.name} harvested!`,
      sub: `Sold at the garden gate for ${crop.sell} 🪙 · ${state.cropsHarvested} harvests · R picks the next seed` };
    announce(`${crop.name} harvested and sold for ${crop.sell} coins.`);
    checkAchievements();
    persist();
    return;
  }
  if (!plot.watered) {
    plot.watered = true;
    playSplash();
    floater(bed.x, bed.y - 90,
      `💧 ${crop.icon} ${crop.name} watered · ripe in ~${Math.ceil(secondsToRipe(plot, state.weather))}s`);
    announce(`${crop.name} watered. It will grow 1.7 times faster.`);
    persist();
    return;
  }
  const left = Math.ceil(secondsToRipe(plot, state.weather));
  floater(bed.x, bed.y - 90,
    `${crop.icon} ${crop.name} ${Math.floor(plot.growth * 100)}% · ripe in ~${left}s`);
  announce(`${crop.name} is ${Math.floor(plot.growth * 100)} percent grown, ripe in about ${left} seconds.`);
}

// ---- the Waystone Lanterns --------------------------------------------------
// E at a sleeping waystone lights it (the first journey to each landmark
// is still made the long way); E at a lit one opens the travel panel, and
// choosing another lit lantern steps the keeper — and Miso — out beside
// it. The network never runs during a time trial or a fishing derby.
function useWaystone(stone) {
  if (!isWaystoneLit(state, stone.id)) {
    state.waystonesLit.push(stone.id);
    state.coins += WAYSTONE_LIGHT_REWARD;
    playWaystone(true);
    launchFireworks(stone.x, stone.y, 3);
    floater(stone.x, stone.y - 240,
      `🌀 ${stone.name} waystone lit +${WAYSTONE_LIGHT_REWARD} 🪙`);
    banner('🌀', `${stone.name} Waystone lit!`,
      waystonesLitCount(state) >= 8
        ? 'All 8 waystones burn — the whole vale is one step away'
        : `${waystonesLitCount(state)}/8 lit · press E here to travel between lit waystones`);
    announce(`You light the ${stone.name} waystone lantern. ` +
      `${waystonesLitCount(state)} of 8 waystones lit. ` +
      'Press E at any lit waystone to travel to another lit one.');
    checkAchievements();
    persist();
    return;
  }
  if (state.race || state.derby) {
    banner('🌀', 'Waystone Lanterns',
      state.race ? 'The time-trial clock is running — no shortcuts'
        : 'The fishing derby clock is running — no shortcuts');
    announce('Waystone travel is closed while a timed event is running.');
    return;
  }
  state.waystoneOpen = stone.id;
  state.waystoneNote = waystonesLitCount(state) < 2
    ? 'Only this lantern burns so far — light another landmark’s waystone to travel.'
    : 'Keys 1–8 or click a lit lantern to travel. Esc to step away.';
  playTalk();
  announce(`The ${stone.name} waystone. ${waystonesLitCount(state)} of 8 ` +
    'waystones lit. Press 1 to 8 to travel to a lit waystone, Esc to step away.');
}

function travelWaystone(dest) {
  if (!dest || !state.waystoneOpen || dest.id === state.waystoneOpen) {
    if (dest && dest.id === state.waystoneOpen) {
      state.waystoneNote = `📍 You are already at the ${dest.name} waystone.`;
      announce(state.waystoneNote);
    }
    return;
  }
  if (!isWaystoneLit(state, dest.id)) {
    state.waystoneNote =
      `💤 The ${dest.name} waystone still sleeps — reach it and press E to light it first.`;
    playSplash();
    announce(state.waystoneNote);
    return;
  }
  if (state.race || state.derby) {
    state.waystoneOpen = null;
    banner('🌀', 'Waystone Lanterns', 'The clock is running — no shortcuts');
    return;
  }
  state.waystoneOpen = null;
  state.fishing = null;
  state.dialogue = null;
  // Step out south of the destination lantern, clear of solid scenery.
  [state.player.x, state.player.y] =
    collideWorld(dest.x, dest.y + 92, 16, scenery.props, 'foot');
  state.player.moving = false;
  state.miso.x = state.player.x - 62; state.miso.y = state.player.y + 26;
  state.miso.vx = 0; state.miso.vy = 0;
  state.camX = state.player.x; state.camY = state.player.y;
  state.nearPlace = dest.landmark;
  state.routeTimer = 0;
  state.waystoneTravels += 1;
  playWaystone(false);
  launchFireworks(dest.x, dest.y, 2);
  floater(dest.x, dest.y - 240, `🌀 ${dest.name}`);
  banner(`${dest.icon}`, dest.name,
    `Waystone journey ${state.waystoneTravels} · ${waystonesLitCount(state)}/8 lanterns lit`);
  announce(`The waystone carries you to ${dest.name}. ` +
    `That is waystone journey ${state.waystoneTravels}.`);
  checkAchievements();
  persist();
}

function nearestInteract() {
  const p = state.player;
  let best = null;
  for (const v of state.villagers) {
    const d = distance(p.x, p.y, v.x, v.y);
    if (d < INTERACT_RADIUS && (!best || d < best.d)) {
      best = { d, kind: 'villager', label: `E · Talk to ${v.name}`, act: () => talkTo(v) };
    }
  }
  for (const s of SHRINES) {
    const d = distance(p.x, p.y, s.x, s.y);
    if (d < INTERACT_RADIUS + 30 && (!best || d < best.d)) {
      const lit = state.shrinesLit.includes(s.id);
      best = { d, kind: 'shrine', label: lit ? `E · ${s.name}` : `E · Light the ${s.name} lantern`,
        act: () => lightShrine(s) };
    }
  }
  for (const fire of CAMPFIRES) {
    const d = distance(p.x, p.y, fire.x, fire.y);
    if (d < INTERACT_RADIUS + 16 && (!best || d < best.d)) {
      best = { d, kind: 'campfire',
        label: state.fishBag.length
          ? `E / C · Cook a fish at the ${fire.name}`
          : `E · ${fire.name} — catch a fish first (Q)`,
        act: () => cookMeal(fire) };
    }
  }
  for (const t of TREASURES) {
    if (state.treasuresDug.includes(t.id)) continue;
    const d = distance(p.x, p.y, t.x, t.y);
    if (d < 96 && (!best || d < best.d)) {
      best = { d, kind: 'treasure',
        label: `E · Dig here — Miso smells treasure 💰 (${state.treasuresDug.length}/10)`,
        act: () => digTreasure(t) };
    }
  }
  {
    const d = distance(p.x, p.y, RACE_START.x, RACE_START.y);
    if (d < RACE_START_RADIUS && (!best || d < best.d)) {
      best = state.race
        ? { d, kind: 'race', label: 'E · Call off the time trial',
            act: () => cancelRace('You called the trial off at the flags') }
        : { d, kind: 'race',
            // On foot the flags only explain: the trial starts from a cart.
            label: '🏁 Cart time trial — hop in a cart (F), then E here',
            act: () => startRace() };
    }
  }
  {
    const d = distance(p.x, p.y, NOTICE_BOARD.x, NOTICE_BOARD.y);
    if (d < NOTICE_BOARD_RADIUS && (!best || d < best.d)) {
      const progress = commissionProgress(state);
      const next = nextCommission(state);
      const label = progress
        ? (!progress.commission.recipient && progress.ready
          ? `E · 📌 Hand in: ${progress.commission.title}`
          : `E · 📌 Notice board — ${progress.commission.title}`)
        : next
          ? `E · 📌 Take commission: ${next.title} (+${next.reward} 🪙)`
          : 'E · 🎆 Launch festival fireworks';
      best = { d, kind: 'board', label, act: () => useNoticeBoard() };
    }
  }
  {
    const d = distance(p.x, p.y, DERBY_BOARD.x, DERBY_BOARD.y);
    if (d < DERBY_BOARD_RADIUS && (!best || d < best.d)) {
      const label = state.derby
        ? `E · 🏆 Derby standings — ${state.derby.score} pts, ${formatDerbyTime(state.derby.timeLeft)} left`
        : `E · 🏆 Start the fishing derby (90s${state.derbyBest != null ? ` · best ${state.derbyBest}` : ''})`;
      best = { d, kind: 'derby', label, act: () => useDerbyBoard() };
    }
  }
  {
    const d = distance(p.x, p.y, WORKSHOP.x, WORKSHOP.y);
    if (d < WORKSHOP_RADIUS && (!best || d < best.d)) {
      const owned = craftsOwned(state);
      best = { d, kind: 'workshop',
        label: owned >= 6
          ? 'E · 🔨 Lantern Workshop — all 6 upgrades crafted (tonic 40 🪙)'
          : `E · 🔨 Lantern Workshop — craft upgrades (${owned}/6 · you have ${state.coins} 🪙)`,
        act: () => useWorkshop() };
    }
  }
  PLOTS.forEach((bed, index) => {
    const d = distance(p.x, p.y, bed.x, bed.y);
    if (d >= PLOT_RADIUS || (best && d >= best.d)) return;
    const plot = state.gardenPlots[index];
    const crop = cropById(plot.crop);
    const seed = CROPS[state.gardenSeed] || CROPS[0];
    const label = !crop
      ? `E · 🌻 Plant ${seed.icon} ${seed.name} (${seed.seed} 🪙 → ${seed.sell} 🪙) · R seed`
      : plotStage(plot) === 3
        ? `E · 🌻 Harvest ${crop.icon} ${crop.name} (+${crop.sell} 🪙)`
        : !plot.watered
          ? `E · 💧 Water ${crop.icon} ${crop.name} (${Math.floor(plot.growth * 100)}%)`
          : `E · ${crop.icon} ${crop.name} ${Math.floor(plot.growth * 100)}% · ripe in ~${Math.ceil(secondsToRipe(plot, state.weather))}s`;
    best = { d, kind: 'garden', label, act: () => useGardenPlot(index) };
  });
  for (const stone of WAYSTONES) {
    const d = distance(p.x, p.y, stone.x, stone.y);
    if (d >= WAYSTONE_RADIUS || (best && d >= best.d)) continue;
    const lit = isWaystoneLit(state, stone.id);
    best = { d, kind: 'waystone',
      label: lit
        ? `E · 🌀 ${stone.name} Waystone — travel (${waystonesLitCount(state)}/8 lit)`
        : `E · 🌀 Light the ${stone.name} Waystone (+${WAYSTONE_LIGHT_REWARD} 🪙 · ${waystonesLitCount(state)}/8 lit)`,
      act: () => useWaystone(stone) };
  }
  // Petting Miso is the fallback E: she follows close, so her score carries
  // a penalty — and a campfire, shrine, treasure mound, the race flags, the
  // notice board or the derby board in range always win the key outright,
  // however close she is sitting.
  const misoD = distance(p.x, p.y, state.miso.x, state.miso.y);
  const keyPriority = best &&
    ['campfire', 'shrine', 'race', 'treasure', 'board', 'derby', 'workshop', 'garden', 'waystone'].includes(best.kind);
  if (misoD < 104 && !keyPriority && (!best || misoD + 110 < best.d)) {
    best = { d: misoD + 110, kind: 'miso', label: 'E · Pet Miso 🐱', act: () => petMiso() };
  }
  return best;
}

function toggleRide() {
  state.fishing = null;
  const p = state.player;
  if (state.riding) {
    const v = state.riding;
    v.speed = 0;
    state.riding = null;
    p.x = v.x + Math.cos(v.angle + Math.PI / 2) * 56;
    p.y = v.y + Math.sin(v.angle + Math.PI / 2) * 56;
    [p.x, p.y] = collideWorld(p.x, p.y, 16, scenery.props, 'foot');
    announce(`You get out of the ${v.name}.`);
    // Hopping out mid-trial calls it off — the clock only runs in a cart.
    if (state.race) cancelRace('You hopped out of the cart — trial called off');
    return;
  }
  let best = null;
  for (const v of state.vehicles) {
    const d = distance(p.x, p.y, v.x, v.y);
    if (d < 104 && (!best || d < best.d)) best = { v, d };
  }
  if (best) {
    state.riding = best.v;
    p.x = best.v.x; p.y = best.v.y;
    playCoin();
    announce(`You climb into the ${best.v.name}. W to drive, F to get out.`);
    banner(best.v.kind === 'boat' ? '⛵' : '🚗', best.v.name,
      best.v.kind === 'boat' ? 'Sail Mirror Lake' : 'Roads are faster than grass');
  }
}

// ---- the festival balloon and the sky rings --------------------------------
function toggleBalloon() {
  const p = state.player, b = state.balloon;
  if (state.flying) {
    // The lake bridge is dry decking, not water: landing on it is allowed.
    if (!onBridge(b.x, b.y) && (inLake(b.x, b.y, -30) || inPond(b.x, b.y, -10))) {
      floater(b.x, b.y - 240, '🎈 Too wet to land here — find dry ground');
      playSplash();
      return;
    }
    state.flying = false;
    b.vx = 0; b.vy = 0;
    // Settle out of any solid centre and set the keeper down where the
    // balloon can always be boarded again (see resolveLanding).
    const settled = resolveLanding(b.x, b.y, scenery.props);
    b.x = settled.x; b.y = settled.y;
    p.x = settled.px; p.y = settled.py;
    playCoin();
    banner('🎈', 'Touchdown', `Sky rings threaded: ${state.skyRings.length}/12 · G beside the balloon to fly again`);
    announce('You land the festival balloon and climb out of the basket.');
    persist();
    return;
  }
  if (state.riding || state.dialogue) return;
  if (distance(p.x, p.y, b.x, b.y) > BOARD_RADIUS) return;
  state.fishing = null;
  state.flying = true;
  state.flights += 1;
  p.x = b.x; p.y = b.y;
  playFlare();
  banner('🎈', 'The Festival Balloon',
    `WASD to steer · thread the gold sky rings (${state.skyRings.length}/12) · G to land`);
  announce('You climb into the festival balloon. Steer with WASD, thread the golden sky rings, press G to land.');
  checkAchievements();
  persist();
}

function stepBalloon(dt, time) {
  const b = state.balloon, p = state.player;
  // Altitude eases up on take-off and settles back down after landing, so
  // the envelope visibly rises over the rooftops instead of teleporting.
  const targetAlt = state.flying ? 1 : 0;
  b.alt += clamp(targetAlt - b.alt, -dt * 0.55, dt * 0.45);
  if (!state.flying) return;
  const [ax, ay] = moveAxis();
  // A gentle valley breeze pushes the balloon east unless you steer against it.
  const windX = 26 + Math.sin(time * 0.23) * 14;
  const windY = Math.cos(time * 0.19) * 10;
  const ease = Math.min(1, dt * 1.7);
  // Balloon Silk & Rigging from the workshop steers 18% faster.
  const balloonSpeed = hasCraft(state, 'silk') ? 525 : 445;
  b.vx += (ax * balloonSpeed + windX - b.vx) * ease;
  b.vy += (ay * balloonSpeed + windY - b.vy) * ease;
  b.x = clamp(b.x + b.vx * dt, 90, WORLD.width - 90);
  b.y = clamp(b.y + b.vy * dt, 90, WORLD.height - 90);
  if (Math.hypot(b.vx, b.vy) > 30) {
    b.angle = Math.atan2(b.vy, b.vx);
    p.facing = b.vx >= 0 ? 1 : -1;
  }
  p.x = b.x; p.y = b.y; p.angle = b.angle; p.moving = true;
  // Threading a ring: close enough to its centre while properly airborne.
  if (b.alt < 0.55) return;
  for (const ring of SKY_RINGS) {
    if (state.skyRings.includes(ring.id)) continue;
    if (distance(b.x, b.y, ring.x, ring.y) > 92) continue;
    state.skyRings.push(ring.id);
    state.coins += RING_REWARD;
    playCatch();
    floater(ring.x, ring.y - 150, `⭕ ${ring.name} +${RING_REWARD} 🪙`);
    state.catchCard = {
      icon: '⭕', life: 3.6,
      title: `${ring.name} threaded!`,
      sub: state.skyRings.length >= 12
        ? 'All 12 sky rings — Keeper of the Sky!'
        : `Sky rings ${state.skyRings.length}/12 · next ring glows on the map (M)`,
    };
    if (state.skyRings.length >= 12) {
      banner('🌤️', 'All 12 sky rings!', 'The whole valley glows beneath you');
    }
    announce(`You thread the ${ring.name}. ${state.skyRings.length} of 12 sky rings.`);
    checkAchievements();
    persist();
  }
}

/** The keeper's first steps: four small things that show off the whole game. */
function guideStepsDone() {
  return [
    state.chapter >= 1,
    state.hasCast || state.fishTotal >= 1,
    state.flights >= 1,
    state.seenMap,
  ];
}
function stepGuide(dt) {
  if (state.guideTimer > 0) state.guideTimer -= dt;
  if (state.guideRewarded || shot) return;
  if (!guideStepsDone().every(Boolean)) return;
  state.guideRewarded = true;
  state.guideTimer = 0;
  state.coins += 40;
  banner('🏮', 'Keeper’s first steps complete', '+40 🪙 · the whole valley is yours now');
  playFanfare();
  persist();
}

function stepPlayer(dt) {
  const p = state.player;
  const [ax, ay] = moveAxis();
  if (state.flying) { setEngine(0, false); return; }
  if (state.riding) {
    const v = state.riding;
    // Polished Cart Gears: 15% more top speed and keener acceleration.
    const geared = v.kind === 'cart' && hasCraft(state, 'gears');
    const maxSpeed = v.kind === 'boat' ? BOAT_MAX_SPEED
      : CART_MAX_SPEED * (geared ? 1.15 : 1);
    const onRoad = v.kind === 'cart' && nearestRoadDistance(v.x, v.y) < 52;
    const surface = v.kind === 'boat' ? 1 : onRoad ? 1 : 0.55;
    if (keys.has('w') || keys.has('arrowup')) v.speed += (geared ? 405 : 340) * dt;
    else if (keys.has('s') || keys.has('arrowdown')) v.speed -= 300 * dt;
    else v.speed -= v.speed * 0.9 * dt;
    v.speed = clamp(v.speed, -maxSpeed * 0.42, maxSpeed * surface);
    const steer = (keys.has('a') || keys.has('arrowleft') ? -1 : 0) +
      (keys.has('d') || keys.has('arrowright') ? 1 : 0);
    v.angle += steer * 2.15 * dt * clamp(Math.abs(v.speed) / 190, 0, 1) * (v.speed < 0 ? -1 : 1);
    const nx = v.x + Math.cos(v.angle) * v.speed * dt;
    const ny = v.y + Math.sin(v.angle) * v.speed * dt;
    [v.x, v.y] = collideWorld(nx, ny, 30, scenery.props, v.kind === 'boat' ? 'boat' : 'cart');
    if (Math.abs(v.x - nx) + Math.abs(v.y - ny) > 4) v.speed *= 0.45;
    p.x = v.x; p.y = v.y; p.angle = v.angle; p.moving = Math.abs(v.speed) > 24;
    setEngine(v.speed / maxSpeed, true);
    return;
  }
  setEngine(0, false);
  const sprinting = (keys.has('shift')) && state.stamina > 0.02 && (ax || ay);
  const fed = state.mealBuff > 0;
  // The Keeper's Satchel halves the stamina a sprint burns.
  const drain = (fed ? 0.17 : 0.34) * (hasCraft(state, 'satchel') ? 0.5 : 1);
  state.stamina = clamp(state.stamina + (sprinting ? -drain : 0.24) * dt, 0, 1);
  // Swift Paw Boots: 12% faster on foot, sprinting or not.
  const speed = (sprinting ? SPRINT_SPEED : WALK_SPEED) * (fed ? 1.18 : 1) *
    (hasCraft(state, 'boots') ? 1.12 : 1);
  p.moving = Boolean(ax || ay);
  if (p.moving) {
    p.angle = Math.atan2(ay, ax);
    if (ax) p.facing = ax > 0 ? 1 : -1;
    const mode = inLake(p.x, p.y) ? 'boat' : 'foot';
    [p.x, p.y] = collideWorld(p.x + ax * speed * dt, p.y + ay * speed * dt, 16, scenery.props, mode);
  }
}

function stepPickups() {
  const p = state.player;
  for (const item of state.pickups) {
    if (item.taken) continue;
    if (item.kind === 'firefly' && state.chapter !== 1) continue;
    if (item.kind === 'gear' && state.chapter !== 3) continue;
    if (distance(p.x, p.y, item.x, item.y) > 52) continue;
    item.taken = true;
    if (item.kind === 'shard') {
      state.shards += 1; state.coins += 15;
      floater(item.x, item.y - 60, '💎 Star shard +15 🪙');
      playPickup();
      if (state.shards === 20) banner('💎', 'All 20 star shards!', 'The valley sparkles for you');
    } else if (item.kind === 'firefly') {
      state.fireflies += 1;
      floater(item.x, item.y - 60, `✨ Firefly ${state.fireflies}/5`);
      playPickup();
      if (state.fireflies === 5) banner('✨', 'Five fireflies gathered', 'Bring them back to Elder Maro');
      state.routeTimer = 0;
    } else {
      state.gears += 1;
      floater(item.x, item.y - 60, `⚙️ Gear ${state.gears}/3`);
      playCoin();
      if (state.gears === 3) banner('⚙️', 'All gears found', 'Give them to Miller Bram');
      state.routeTimer = 0;
    }
    persist();
  }
}

function stepDiscovery() {
  const place = landmarkNameAt(state.player.x, state.player.y);
  if (!place || place.id === state.nearPlace) return;
  state.nearPlace = place.id;
  if (!state.discovered.includes(place.id)) {
    state.discovered.push(place.id);
    state.coins += 25;
    banner(place.icon, place.name, `New landmark discovered · +25 🪙 (${state.discovered.length}/8)`);
    playPickup();
    persist();
  } else {
    banner(place.icon, place.name);
  }
}

function startJourney(continueSave) {
  const saved = continueSave ? loadGame() : null;
  if (!continueSave) clearSave();
  state = freshState();
  state.screen = 'play';
  if (saved) {
    Object.assign(state, {
      chapter: saved.chapter ?? 0, coins: saved.coins ?? 0, shards: saved.shards ?? 0,
      fireflies: saved.fireflies ?? 0, gears: saved.gears ?? 0,
      shrinesLit: saved.shrinesLit ?? [], discovered: saved.discovered ?? ['village'],
      playSeconds: saved.playSeconds ?? 0,
      fishBag: Array.isArray(saved.fishBag) ? saved.fishBag : [],
      fishCodex: saved.fishCodex && typeof saved.fishCodex === 'object' ? saved.fishCodex : {},
      fishTotal: saved.fishTotal ?? 0, mealsCooked: saved.mealsCooked ?? 0,
      wispsScattered: saved.wispsScattered ?? 0,
      achievements: Array.isArray(saved.achievements) ? saved.achievements : [],
      hearts: clamp(saved.hearts ?? 5, 1, 5),
      // Balloon fields default cleanly for saves from before it existed.
      skyRings: Array.isArray(saved.skyRings)
        ? [...new Set(saved.skyRings.filter((id) => SKY_RINGS.some((r) => r.id === id)))] : [],
      flights: saved.flights ?? 0,
      hasCast: Boolean(saved.hasCast), seenMap: Boolean(saved.seenMap),
      guideRewarded: Boolean(saved.guideRewarded),
      // Miso, treasure and the time trial default cleanly for older saves.
      misoPets: saved.misoPets ?? 0,
      treasuresDug: Array.isArray(saved.treasuresDug)
        ? [...new Set(saved.treasuresDug.filter((id) => TREASURES.some((t) => t.id === id)))] : [],
      treasureClues: Array.isArray(saved.treasureClues)
        ? [...new Set(saved.treasureClues.filter((id) => TREASURES.some((t) => t.id === id)))] : [],
      raceBest: Number.isFinite(saved.raceBest) ? saved.raceBest : null,
      racesFinished: saved.racesFinished ?? 0,
      // Notice-board commissions default cleanly for older saves, and a
      // hand-edited or stale active commission is dropped, never trusted.
      commissionsDone: Array.isArray(saved.commissionsDone)
        ? [...new Set(saved.commissionsDone.filter((id) => commissionById(id)))] : [],
      activeCommission: null,
      // Derby records default cleanly for saves from before the board existed.
      derbyBest: Number.isFinite(saved.derbyBest) ? saved.derbyBest : null,
      derbiesPlayed: Math.max(0, saved.derbiesPlayed | 0),
      derbyWins: Math.max(0, saved.derbyWins | 0),
      derbyMedals: {
        gold: Math.max(0, saved.derbyMedals?.gold | 0),
        silver: Math.max(0, saved.derbyMedals?.silver | 0),
        bronze: Math.max(0, saved.derbyMedals?.bronze | 0),
      },
      // Workshop crafts default cleanly for older saves; only real,
      // permanent craft ids survive a hand-edited save.
      crafts: Array.isArray(saved.crafts)
        ? [...new Set(saved.crafts.filter((id) =>
          craftById(id) && !craftById(id).repeatable))] : [],
      tonicsDrunk: Math.max(0, saved.tonicsDrunk | 0),
      // The Keeper's Garden defaults cleanly for older saves.
      ...sanitizeGarden(saved),
      // The Waystone Lanterns default cleanly for older saves.
      ...sanitizeWaystones(saved),
    });
    if (saved.activeCommission && commissionById(saved.activeCommission.id) &&
        !state.commissionsDone.includes(saved.activeCommission.id)) {
      state.activeCommission = {
        id: saved.activeCommission.id,
        baseline: Number.isFinite(saved.activeCommission.baseline)
          ? saved.activeCommission.baseline : 0,
        goal: Number.isFinite(saved.activeCommission.goal)
          ? Math.max(0, saved.activeCommission.goal) : 0,
      };
    }
    state.balloon.x = clamp(saved.balloonX ?? BALLOON_DOCK.x, 90, WORLD.width - 90);
    state.balloon.y = clamp(saved.balloonY ?? BALLOON_DOCK.y, 90, WORLD.height - 90);
    state.guideTimer = state.guideRewarded ? 0 : 120;
    state.player.x = saved.x ?? 700; state.player.y = saved.y ?? 1600;
    // A save made mid-flight stores keeper and balloon at the same spot, so
    // Continue used to set the keeper down standing in Mirror Lake with the
    // balloon beside them. New saves record `flying` and resume airborne;
    // older saves are recognised by the keeper standing in deep water next
    // to the balloon, and resume airborne the same way. A keeper in deep
    // water far from the balloon was on the boat (vehicles are not saved):
    // set them on the nearest shore instead. A balloon left over deep water
    // with nobody aboard (a mid-flight collapse did that) returns to its
    // dock rather than stranding there for good.
    const balloonNear = distance(state.player.x, state.player.y,
      state.balloon.x, state.balloon.y) <= BOARD_RADIUS;
    if (saved.flying || (inDeepWater(state.player.x, state.player.y) && balloonNear)) {
      state.flying = true;
      state.balloon.alt = 1;
      state.player.x = state.balloon.x; state.player.y = state.balloon.y;
    } else {
      if (inDeepWater(state.player.x, state.player.y)) {
        [state.player.x, state.player.y] =
          collideWorld(state.player.x, state.player.y, 16, scenery.props, 'foot');
        if (inDeepWater(state.player.x, state.player.y)) {
          state.player.x = BALLOON_DOCK.x; state.player.y = BALLOON_DOCK.y;
        }
      }
      if (inDeepWater(state.balloon.x, state.balloon.y)) {
        state.balloon.x = BALLOON_DOCK.x; state.balloon.y = BALLOON_DOCK.y;
      }
    }
    // Shards already counted stay collected.
    let toHide = state.shards;
    for (const item of state.pickups) {
      if (item.kind === 'shard' && toHide > 0) { item.taken = true; toHide -= 1; }
    }
    banner('🏮', 'Welcome back, keeper', CHAPTERS[state.chapter]?.title || 'Free roam');
  } else {
    state.guideTimer = 180;
    banner('🏮', 'Lantern Village', 'Talk to Elder Maro by the great lantern');
  }
  // Miso wakes beside the keeper wherever the journey resumes.
  state.miso.x = state.player.x - 62; state.miso.y = state.player.y + 26;
  state.camX = state.player.x; state.camY = state.player.y;
  announce('Lantern Vale. Follow the gold route to your quest.');
}

let buttons = [];
function handleButtons() {
  if (!mouse.clicked) return;
  const hit = hitButton(buttons, mouse.x, mouse.y);
  if (!hit) return;
  ensureAudio(); playTalk();
  const label = hit.label;
  if (label.includes('Continue') || label.includes('Begin')) startJourney(label.includes('Continue'));
  else if (label.includes('New journey')) startJourney(false);
  else if (label.includes('How to play')) { state.helpFrom = state.screen; state.screen = 'help'; }
  else if (label === 'Back') state.screen = state.helpFrom;
  else if (label.includes('Keep exploring') || label.includes('Keep exploring the vale')) state.screen = 'play';
  else if (label.includes('Title')) { persist(); state.screen = 'title'; }
}

function update(dt, time) {
  if (state.banner && !shot) {
    state.banner.life -= dt;
    if (state.banner.life <= 0) state.banner = state.bannerQueue.shift() || null;
  }
  if (state.catchCard && !shot) state.catchCard.life -= dt;
  state.floaters = state.floaters.filter((f) => (f.life -= dt) > 0);
  for (const f of state.floaters) f.y -= 42 * dt;
  // Screenshot scenes hold their staged fireworks frozen, like everything else.
  if (!shot) stepFireworks(dt);
  state.flash = Math.max(0, state.flash - dt);
  if (state.screen === 'title') {
    // A slow scenic pan over the village and lake behind the title.
    state.dayPhase = 0.455;
    state.weather = 'petals';
    state.camX = 1250 + Math.sin(time * 0.05) * 620;
    state.camY = 1250 + Math.cos(time * 0.037) * 300;
    state.zoom = 0.72;
    handleButtons();
    if (wasPressed('enter', ' ')) startJourney(Boolean(loadGame()));
    return;
  }
  if (state.screen === 'help' || state.screen === 'pause' || state.screen === 'victory') {
    handleButtons();
    if (wasPressed('escape', 'p') && state.screen !== 'victory') {
      state.screen = state.screen === 'help' ? state.helpFrom : 'play';
    }
    return;
  }
  // Playing.
  state.playSeconds += dt;
  if (!shot) state.dayPhase = (state.dayPhase + dt / DAY_SECONDS) % 1;
  state.weatherTimer -= dt;
  if (state.weatherTimer <= 0) {
    state.weatherTimer = 55 + Math.random() * 60;
    state.weather = ['clear', 'petals', 'clear', 'rain'][Math.floor(Math.random() * 4)];
  }
  if (wasPressed('m') && !state.workshopOpen && !state.waystoneOpen) { state.mapOpen = !state.mapOpen; state.journalOpen = false; state.seenMap = true; }
  if (wasPressed('b', 'j') && !state.workshopOpen && !state.waystoneOpen) { state.journalOpen = !state.journalOpen; state.mapOpen = false; state.seenMap = true; }
  if (wasPressed('escape')) {
    if (state.waystoneOpen) state.waystoneOpen = null;
    else if (state.workshopOpen) state.workshopOpen = false;
    else if (state.mapOpen) state.mapOpen = false;
    else if (state.journalOpen) state.journalOpen = false;
    else if (state.race) cancelRace('You called the trial off');
    else if (state.derby) cancelDerby('You called the derby off');
    else state.screen = 'pause';
  }
  if (wasPressed('p') && !state.workshopOpen && !state.waystoneOpen) state.screen = 'pause';
  if (wasPressed('h') && !state.workshopOpen && !state.waystoneOpen) { state.helpFrom = 'play'; state.screen = 'help'; }
  if (wasPressed('n')) { toggleMute(); banner(isMuted() ? '🔇' : '🔊', isMuted() ? 'Sound off' : 'Sound on'); }
  state.routeTimer -= dt;
  if (state.routeTimer <= 0) {
    state.routeTimer = 0.6;
    const target = objectiveTarget(state);
    state.route = target ? findRoute(state.player.x, state.player.y, target[0], target[1]) : null;
  }
  // The derby clock runs even with the map or journal open — the rivals do
  // not stop fishing while you read.
  stepDerby(dt);
  // Crops keep growing while the map or journal is open, like the derby
  // clock — and a ripe bed calls out wherever in the vale you are.
  if (!shot) {
    const ripened = stepGarden(state, dt);
    if (ripened.length) {
      const ripe = ripeCount(state);
      banner('🌻', ripened.length === 1
        ? `${ripened[0].icon} ${ripened[0].name} ripe!`
        : `${ripened.length} crops ripe in the garden!`,
      `Harvest at the 🌻 Keeper's Garden south-west of the plaza (${ripe} ripe)`);
      playPickup();
      announce(`A crop is ripe in the Keeper's Garden. ${ripe} ripe in all.`);
      persist();
    }
  }
  if (state.mapOpen || state.journalOpen) return;
  if (state.workshopOpen) {
    // The bench owns the frame: 1–7 (or a click on a row) crafts, E or Esc
    // steps away. The derby clock above keeps running, as it does for the
    // map — but nobody crafts from a cart, so no trial can be under way.
    if (wasPressed('e')) { state.workshopOpen = false; return; }
    for (let i = 0; i < CRAFTS.length; i += 1) {
      if (wasPressed(String(i + 1))) { buyCraft(CRAFTS[i]); return; }
    }
    if (mouse.clicked) {
      const hit = hitButton(buttons, mouse.x, mouse.y);
      if (hit?.label.startsWith('craft:')) {
        buyCraft(craftById(hit.label.slice('craft:'.length)));
      } else if (hit?.label === 'workshop-close') {
        state.workshopOpen = false;
      }
    }
    return;
  }
  if (state.waystoneOpen) {
    // The waystone owns the frame: 1–8 (or a click on a row) travels to a
    // lit lantern, E or Esc steps away. No trial or derby can be running —
    // useWaystone refuses to open the panel while a clock runs.
    if (wasPressed('e')) { state.waystoneOpen = null; return; }
    for (let i = 0; i < WAYSTONES.length; i += 1) {
      if (wasPressed(String(i + 1))) { travelWaystone(WAYSTONES[i]); return; }
    }
    if (mouse.clicked) {
      const hit = hitButton(buttons, mouse.x, mouse.y);
      if (hit?.label.startsWith('waystone:')) {
        travelWaystone(waystoneById(hit.label.slice('waystone:'.length)));
      } else if (hit?.label === 'waystone-close') {
        state.waystoneOpen = null;
      }
    }
    return;
  }
  if (state.dialogue && (wasPressed('e', 'enter') || mouse.clicked)) {
    state.dialogue = null;
    endFrameSoon();
    return;
  }
  if (wasPressed('r') && !state.riding && !state.flying && !state.dialogue &&
      distance(state.player.x, state.player.y, GARDEN.x, GARDEN.y) < 360) {
    state.gardenSeed = (state.gardenSeed + 1) % CROPS.length;
    const seed = CROPS[state.gardenSeed];
    floater(state.player.x, state.player.y - 110,
      `${seed.icon} ${seed.name} · seed ${seed.seed} 🪙 → ${seed.sell} 🪙 · ~${seed.growSeconds}s`);
    playTalk();
    announce(`Seed selected: ${seed.name}, ${seed.seed} coins, sells for ${seed.sell}.`);
  }
  if (wasPressed('f') && !state.flying) toggleRide();
  if (wasPressed('g')) toggleBalloon();
  const interact = state.riding || state.flying ? null : nearestInteract();
  const fishSpot = state.riding || state.flying ? null : nearestFishingSpot();
  const campfire = state.riding || state.flying ? null : nearestCampfire();
  const nearBalloon = !state.flying && !state.riding &&
    distance(state.player.x, state.player.y, state.balloon.x, state.balloon.y) <= BOARD_RADIUS;
  // A fishing bank's Q hint leads; an overlapping E interaction (the harbour
  // shrine stands 52px from its dock) rides along on a second line instead
  // of hiding the Q hint — or being hidden by it. A campfire interact is
  // already covered by the C hint, so it isn't repeated.
  const fishPrompt = fishSpot
    ? `Q · Fish at ${fishSpot.name}${campfire ? '   ·   C · Cook' : ''}` +
      (interact && interact.kind !== 'campfire' ? `\n${interact.label}` : '')
    : '';
  const nextRing = state.flying ? nearestSkyRing(state) : null;
  // The time trial starts only from a cart at the flags; E there (or Esc
  // anywhere, or hopping out) calls a running trial off.
  const atRaceFlags = distance(state.player.x, state.player.y,
    RACE_START.x, RACE_START.y) < RACE_START_RADIUS;
  const racePrompt = state.race
    ? (atRaceFlags ? 'E · Call off the time trial   ·   F · Get out (cancels)' : '')
    : atRaceFlags && state.riding?.kind === 'cart'
      ? `E · Start the 🏁 cart time trial (best ${formatRaceTime(state.raceBest)})   ·   F · Get out`
      : atRaceFlags && state.riding
        ? '🏁 The trial needs a cart   ·   F · Get out'
        : '';
  state.prompt = state.flying
    ? `G · Land the balloon${nextRing
      ? `   ·   ⭕ ${nextRing.ring.name} ${Math.round(nextRing.d / 10)} m` : '   ·   ⭕ all 12 rings threaded!'}`
    : state.riding ? (racePrompt || 'F · Get out')
    : state.fishing ? ''
    : nearBalloon ? 'G · Ride the festival balloon 🎈'
    : fishSpot ? fishPrompt
    : interact?.kind === 'miso' &&
        state.vehicles.some((v) => distance(state.player.x, state.player.y, v.x, v.y) < 104)
      ? 'F · Ride   ·   E · Pet Miso 🐱'
    : interact ? interact.label
    : campfire ? (state.fishBag.length ? `C · Cook at the ${campfire.name}` : `🔥 ${campfire.name} — catch a fish first`)
    : state.vehicles.some((v) => distance(state.player.x, state.player.y, v.x, v.y) < 104)
      ? 'F · Ride' : '';
  if (interact && wasPressed('e')) interact.act();
  else if (state.riding && atRaceFlags && wasPressed('e')) {
    if (state.race) cancelRace('You called the trial off at the flags');
    else startRace();
  }
  if (wasPressed('q') && !state.riding && !state.dialogue) {
    if (state.fishing) reelIn();
    else if (fishSpot) startFishing(fishSpot);
  }
  if (wasPressed('c') && campfire && !state.riding && !state.dialogue) cookMeal(campfire);
  stepFishing(dt);
  state.mealBuff = Math.max(0, state.mealBuff - dt);
  state.flareCooldown = Math.max(0, state.flareCooldown - dt);
  state.flareTimer = Math.max(0, state.flareTimer - dt);
  if (wasPressed(' ') && state.flareCooldown <= 0 && !state.riding && !state.flying) {
    // The Bright Festival Lantern flares 60% farther and recharges sooner;
    // render.js draws the ring at state.flareRadius so picture and rule agree.
    const bright = hasCraft(state, 'lantern');
    state.flareRadius = bright ? FLARE_RADIUS * 1.6 : FLARE_RADIUS;
    state.flareCooldown = bright ? 0.55 : 0.9; state.flareTimer = 0.45;
    playFlare();
    for (const w of state.wisps) {
      if (w.alive && distance(w.x, w.y, state.player.x, state.player.y) < state.flareRadius) {
        w.hp -= 1; w.stun = 1.6;
        if (w.hp <= 0) {
          w.alive = false; w.respawn = 26;
          state.coins += 10;
          state.wispsScattered += 1;
          floater(w.x, w.y - 60, '✨ Wisp scattered +10 🪙');
        }
      }
    }
  }
  // Screenshot scenes hold their staged moment however long the capture
  // takes: no driving off, no wandering into frame, no banner overwrites.
  if (!shot) { stepPlayer(dt); stepBalloon(dt, time); stepGuide(dt); stepMiso(dt); stepRace(dt); }
  state.hurtCooldown = Math.max(0, state.hurtCooldown - dt);
  if (!shot) stepEntities(state, dt, darknessAt(state.dayPhase));
  for (const event of state.events.splice(0)) {
    if (event.type === 'hurt') {
      playHurt(); state.fishing = null;
      floater(state.player.x, state.player.y - 110, '💜 Ouch!');
    }
  }
  if (state.hearts <= 0) {
    state.hearts = 5;
    state.riding = null;
    // Collapsing mid-flight over deep water would strand the balloon there
    // with no way back aboard; it drifts home to its dock instead.
    if (state.flying && inDeepWater(state.balloon.x, state.balloon.y)) {
      state.balloon.x = BALLOON_DOCK.x; state.balloon.y = BALLOON_DOCK.y;
      state.balloon.vx = 0; state.balloon.vy = 0;
    }
    state.flying = false;
    state.race = null;
    state.derby = null;
    state.waystoneOpen = null;
    state.player.x = 700; state.player.y = 1600;
    state.miso.x = 640; state.miso.y = 1646; state.miso.vx = 0; state.miso.vy = 0;
    banner('🏮', 'You wake in Lantern Village', 'The lanterns kept you safe — Miso stayed by you');
  }
  if (!shot) {
    if (!state.flying) stepPickups();
    stepDiscovery();
  }
  checkAchievements();
  if (!shot) {
    const targetZoom = state.flying ? 0.58 : state.riding ? 0.8 : 0.95;
    state.zoom += (targetZoom - state.zoom) * Math.min(1, dt * 3);
    state.camX += (state.player.x - state.camX) * Math.min(1, dt * 4.5);
    state.camY += (state.player.y - state.camY) * Math.min(1, dt * 4.5);
  }
  state.saveTimer -= dt;
  if (state.saveTimer <= 0) { state.saveTimer = 8; if (!shot) persist(); }
}
function toggleMuteLabel() { return 'Sound toggled (N)'; }
let endFrameQueued = false;
function endFrameSoon() { endFrameQueued = true; }

function draw(time) {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#79b657';
  g.fillRect(0, 0, width, height);
  const view = { camX: state.camX, camY: state.camY, zoom: state.zoom, width, height };
  // Keep the camera inside the world where the screen allows.
  view.camX = clamp(view.camX, Math.min(width / view.zoom / 2, WORLD.width / 2),
    Math.max(WORLD.width - width / view.zoom / 2, WORLD.width / 2));
  view.camY = clamp(view.camY, Math.min(height / view.zoom / 2, WORLD.height / 2),
    Math.max(WORLD.height - height / view.zoom / 2, WORLD.height / 2));
  drawWorld(g, view, state, scenery, time);
  buttons = [];
  if (state.screen === 'title') {
    buttons = drawTitle(g, width, height, Boolean(loadGame()), mouse, time);
  } else if (state.screen === 'help') {
    buttons = drawHelp(g, width, height, mouse);
  } else if (state.screen === 'pause') {
    drawHud(time);
    buttons = drawPause(g, width, height, mouse);
  } else if (state.screen === 'victory') {
    drawHud(time);
    buttons = drawVictory(g, state, width, height, mouse, time);
  } else {
    buttons = drawHud(time) || [];
  }
}
function drawHud(time) {
  // The map, journal and workshop own the whole frame — no HUD bleeding
  // through behind. The workshop returns its row buttons for click-crafting,
  // and a fresh honour banner still shows over the bench.
  if (state.mapOpen) { drawBigMap(g, state, width, height); return; }
  if (state.journalOpen) { drawJournal(g, state, width, height); return; }
  if (state.workshopOpen) {
    const rows = drawWorkshop(g, state, width, height, mouse);
    drawBanner(g, state.banner, width);
    return rows;
  }
  if (state.waystoneOpen) {
    const rows = drawWaystones(g, state, width, height, mouse);
    drawBanner(g, state.banner, width);
    return rows;
  }
  drawQuestTracker(g, state, width);
  drawGuideCard(g, state, width);
  drawCompass(g, state, width);
  drawMinimap(g, state, width);
  drawStatusBars(g, state, height);
  drawControlsHint(g, state, width, height);
  drawBanner(g, state.banner, width);
  drawRaceHud(g, state, width);
  drawDerbyHud(g, state, width);
  drawCatchCard(g, state, width, height);
  drawFishingMeter(g, state, width, height);
  drawPrompt(g, state.dialogue ? '' : state.prompt, width, height);
  drawDialogue(g, state.dialogue, width, height);
}

installInput(canvas, ensureAudio);
let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  update(dt, now / 1000);
  draw(now / 1000);
  endFrame();
  endFrameQueued = false;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
