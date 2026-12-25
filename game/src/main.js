// Lantern Vale: an open-world valley you cross on foot, by lantern cart and by
// boat. This module owns the game state and loop — movement and driving, quests
// and dialogue, pickups, discovery, weather and the day-night cycle — while
// render.js draws the world and hud.js draws everything over it.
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
  drawPause, drawVictory, drawJournal, drawCatchCard, drawFishingMeter, hitButton } from './hud.js';
import { installInput, keys, moveAxis, wasPressed, endFrame, mouse } from './input.js';
import { ensureAudio, playPickup, playCoin, playFanfare, playFlare, playHurt,
  playTalk, playSplash, playBite, playCatch, playCook,
  setEngine, toggleMute, isMuted } from './audio.js';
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
  return (1.7 + Math.random() * 2.6) * (eager ? 0.72 : 1);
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
  const species = rollFish(spot, darknessAt(state.dayPhase), duskAt(state.dayPhase));
  const isNew = !(state.fishCodex[species.id] > 0);
  state.fishCodex[species.id] = (state.fishCodex[species.id] || 0) + 1;
  state.fishBag.push(species.id);
  state.fishTotal += 1;
  state.coins += species.value;
  state.catchCard = {
    icon: species.icon, life: 3.6,
    title: `${isNew ? 'New species! ' : ''}${species.name}`,
    sub: `${species.rarity} · +${species.value} 🪙 bounty · journal ${speciesKnown(state)}/8 · cook at 🔥`,
  };
  floater(spot.castX, spot.castY - 70, `${species.icon} ${species.name}!`);
  playCatch();
  announce(`You caught a ${species.name}. It is in your bag; cook it at a campfire.`);
  checkAchievements();
  persist();
}
function reelIn() {
  const spot = FISHING_SPOTS.find((s) => s.id === state.fishing.spotId);
  const phase = state.fishing.phase;
  state.fishing = null;
  if (phase === 'bite' && spot) landFish(spot);
  else {
    playSplash();
    floater(state.player.x, state.player.y - 110, '🎣 Reeled in — nothing yet');
  }
}
function stepFishing(dt) {
  if (!state.fishing || shot) return;
  const [ax, ay] = moveAxis();
  if (ax || ay) { // walking away reels the line in
    state.fishing = null;
    floater(state.player.x, state.player.y - 110, '🎣 Line reeled in');
    return;
  }
  state.fishing.timer -= dt;
  if (state.fishing.timer > 0) return;
  if (state.fishing.phase === 'waiting') {
    state.fishing.phase = 'bite';
    state.fishing.timer = BITE_WINDOW;
    playBite();
    announce('A bite! Press Q to reel it in.');
  } else {
    // It slipped the hook — the cast stays out for another try.
    const spot = FISHING_SPOTS.find((s) => s.id === state.fishing.spotId);
    if (spot) floater(spot.castX, spot.castY - 64, '💦 It slipped away…');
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
  state.mealBuff = 45;
  state.catchCard = {
    icon: '🍲', life: 3.6,
    title: `Cooked ${species.name}`,
    sub: 'Hearts mended · stamina full · paws quickened for 45s',
  };
  floater(fire.x, fire.y - 120, '🍲 Warm meal!');
  playCook();
  announce(`You cook the ${species.name}. Hearts mended and paws quickened.`);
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
  b.vx += (ax * 445 + windX - b.vx) * ease;
  b.vy += (ay * 445 + windY - b.vy) * ease;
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
    const maxSpeed = v.kind === 'boat' ? BOAT_MAX_SPEED : CART_MAX_SPEED;
    const onRoad = v.kind === 'cart' && nearestRoadDistance(v.x, v.y) < 52;
    const surface = v.kind === 'boat' ? 1 : onRoad ? 1 : 0.55;
    if (keys.has('w') || keys.has('arrowup')) v.speed += 340 * dt;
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
  state.stamina = clamp(state.stamina + (sprinting ? (fed ? -0.17 : -0.34) : 0.24) * dt, 0, 1);
  const speed = (sprinting ? SPRINT_SPEED : WALK_SPEED) * (fed ? 1.18 : 1);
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
    });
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
  if (wasPressed('m')) { state.mapOpen = !state.mapOpen; state.journalOpen = false; state.seenMap = true; }
  if (wasPressed('b', 'j')) { state.journalOpen = !state.journalOpen; state.mapOpen = false; state.seenMap = true; }
  if (wasPressed('escape')) {
    if (state.mapOpen) state.mapOpen = false;
    else if (state.journalOpen) state.journalOpen = false;
    else state.screen = 'pause';
  }
  if (wasPressed('p')) state.screen = 'pause';
  if (wasPressed('h')) { state.helpFrom = 'play'; state.screen = 'help'; }
  if (wasPressed('n')) { toggleMute(); banner(isMuted() ? '🔇' : '🔊', isMuted() ? 'Sound off' : 'Sound on'); }
  state.routeTimer -= dt;
  if (state.routeTimer <= 0) {
    state.routeTimer = 0.6;
    const target = objectiveTarget(state);
    state.route = target ? findRoute(state.player.x, state.player.y, target[0], target[1]) : null;
  }
  if (state.mapOpen || state.journalOpen) return;
  if (state.dialogue && (wasPressed('e', 'enter') || mouse.clicked)) {
    state.dialogue = null;
    endFrameSoon();
    return;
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
  state.prompt = state.flying
    ? `G · Land the balloon${nextRing
      ? `   ·   ⭕ ${nextRing.ring.name} ${Math.round(nextRing.d / 10)} m` : '   ·   ⭕ all 12 rings threaded!'}`
    : state.riding ? 'F · Get out'
    : state.fishing ? ''
    : nearBalloon ? 'G · Ride the festival balloon 🎈'
    : fishSpot ? fishPrompt
    : interact ? interact.label
    : campfire ? (state.fishBag.length ? `C · Cook at the ${campfire.name}` : `🔥 ${campfire.name} — catch a fish first`)
    : state.vehicles.some((v) => distance(state.player.x, state.player.y, v.x, v.y) < 104)
      ? 'F · Ride' : '';
  if (interact && wasPressed('e')) interact.act();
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
    state.flareCooldown = 0.9; state.flareTimer = 0.45;
    playFlare();
    for (const w of state.wisps) {
      if (w.alive && distance(w.x, w.y, state.player.x, state.player.y) < FLARE_RADIUS) {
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
  if (!shot) { stepPlayer(dt); stepBalloon(dt, time); stepGuide(dt); }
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
    state.player.x = 700; state.player.y = 1600;
    banner('🏮', 'You wake in Lantern Village', 'The lanterns kept you safe');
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
    drawHud(time);
  }
}
function drawHud(time) {
  // The map and journal own the whole frame — no HUD bleeding through behind.
  if (state.mapOpen) { drawBigMap(g, state, width, height); return; }
  if (state.journalOpen) { drawJournal(g, state, width, height); return; }
  drawQuestTracker(g, state, width);
  drawGuideCard(g, state, width);
  drawCompass(g, state, width);
  drawMinimap(g, state, width);
  drawStatusBars(g, state, height);
  drawControlsHint(g, state, width, height);
  drawBanner(g, state.banner, width);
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
