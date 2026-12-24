// Lantern Vale: an open-world valley you cross on foot, by lantern cart and by
// boat. This module owns the game state and loop — movement and driving, quests
// and dialogue, pickups, discovery, weather and the day-night cycle — while
// render.js draws the world and hud.js draws everything over it.
import { WORLD, DAY_SECONDS, WALK_SPEED, SPRINT_SPEED, CART_MAX_SPEED,
  BOAT_MAX_SPEED, INTERACT_RADIUS, FLARE_RADIUS } from './config.js';
import { buildScenery, collideWorld, findRoute, nearestRoadDistance, inLake } from './world.js';
import { CHAPTERS, SHRINES, FIREFLY_SPOTS, GEAR_SPOTS, SHARD_SPOTS, objectiveTarget } from './quests.js';
import { VILLAGERS, makeVehicles, makeWisps, stepEntities } from './entities.js';
import { buildTerrain, drawWorld, darknessAt, landmarkNameAt } from './render.js';
import { drawQuestTracker, drawCompass, drawMinimap, drawBigMap, drawStatusBars,
  drawControlsHint, drawPrompt, drawDialogue, drawBanner, drawTitle, drawHelp,
  drawPause, drawVictory, hitButton } from './hud.js';
import { installInput, keys, moveAxis, wasPressed, endFrame, mouse } from './input.js';
import { ensureAudio, playPickup, playCoin, playFanfare, playFlare, playHurt,
  playTalk, setEngine, toggleMute, isMuted } from './audio.js';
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
    screen: 'title', helpFrom: 'title', mapOpen: false,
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
    dialogue: null, banner: null, floaters: [], events: [],
    flareTimer: 0, flareCooldown: 0, hurtCooldown: 0, flash: 0,
    playSeconds: 0, saveTimer: 0, prompt: '', nearPlace: 'village',
  };
}
let state = freshState();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
if (shot) stageShot(shot, state);

function persist() { if (!shot) saveGame(state); }
function announce(message) { status.textContent = message; }
function banner(icon, title, sub = '') { state.banner = { icon, title, sub, life: 3.4 }; }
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
    say('The festival lanterns went dark, keeper. Gather 5 fireflies in Pinewood Hollow, north of here.');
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

function nearestInteract() {
  const p = state.player;
  let best = null;
  for (const v of state.villagers) {
    const d = distance(p.x, p.y, v.x, v.y);
    if (d < INTERACT_RADIUS && (!best || d < best.d)) {
      best = { d, label: `E · Talk to ${v.name}`, act: () => talkTo(v) };
    }
  }
  for (const s of SHRINES) {
    const d = distance(p.x, p.y, s.x, s.y);
    if (d < INTERACT_RADIUS + 30 && (!best || d < best.d)) {
      const lit = state.shrinesLit.includes(s.id);
      best = { d, label: lit ? `E · ${s.name}` : `E · Light the ${s.name} lantern`,
        act: () => lightShrine(s) };
    }
  }
  return best;
}

function toggleRide() {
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

function stepPlayer(dt) {
  const p = state.player;
  const [ax, ay] = moveAxis();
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
  state.stamina = clamp(state.stamina + (sprinting ? -0.34 : 0.24) * dt, 0, 1);
  const speed = sprinting ? SPRINT_SPEED : WALK_SPEED;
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
    });
    state.player.x = saved.x ?? 700; state.player.y = saved.y ?? 1600;
    // Shards already counted stay collected.
    let toHide = state.shards;
    for (const item of state.pickups) {
      if (item.kind === 'shard' && toHide > 0) { item.taken = true; toHide -= 1; }
    }
    banner('🏮', 'Welcome back, keeper', CHAPTERS[state.chapter]?.title || 'Free roam');
  } else {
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
  if (state.banner) state.banner.life -= dt;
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
  if (wasPressed('m')) state.mapOpen = !state.mapOpen;
  if (wasPressed('escape')) {
    if (state.mapOpen) state.mapOpen = false;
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
  if (state.mapOpen) return;
  if (state.dialogue && (wasPressed('e', 'enter') || mouse.clicked)) {
    state.dialogue = null;
    endFrameSoon();
    return;
  }
  if (wasPressed('f')) toggleRide();
  const interact = state.riding ? null : nearestInteract();
  state.prompt = state.riding ? 'F · Get out'
    : interact ? interact.label
    : state.vehicles.some((v) => distance(state.player.x, state.player.y, v.x, v.y) < 104)
      ? 'F · Ride' : '';
  if (interact && wasPressed('e')) interact.act();
  state.flareCooldown = Math.max(0, state.flareCooldown - dt);
  state.flareTimer = Math.max(0, state.flareTimer - dt);
  if (wasPressed(' ') && state.flareCooldown <= 0 && !state.riding) {
    state.flareCooldown = 0.9; state.flareTimer = 0.45;
    playFlare();
    for (const w of state.wisps) {
      if (w.alive && distance(w.x, w.y, state.player.x, state.player.y) < FLARE_RADIUS) {
        w.hp -= 1; w.stun = 1.6;
        if (w.hp <= 0) {
          w.alive = false; w.respawn = 26;
          state.coins += 10;
          floater(w.x, w.y - 60, '✨ Wisp scattered +10 🪙');
        }
      }
    }
  }
  stepPlayer(dt);
  state.hurtCooldown = Math.max(0, state.hurtCooldown - dt);
  stepEntities(state, dt, darknessAt(state.dayPhase));
  for (const event of state.events.splice(0)) {
    if (event.type === 'hurt') { playHurt(); floater(state.player.x, state.player.y - 110, '💜 Ouch!'); }
  }
  if (state.hearts <= 0) {
    state.hearts = 5;
    state.riding = null;
    state.player.x = 700; state.player.y = 1600;
    banner('🏮', 'You wake in Lantern Village', 'The lanterns kept you safe');
  }
  stepPickups();
  stepDiscovery();
  if (!shot) {
    const targetZoom = state.riding ? 0.8 : 0.95;
    state.zoom += (targetZoom - state.zoom) * Math.min(1, dt * 3);
  }
  state.camX += (state.player.x - state.camX) * Math.min(1, dt * 4.5);
  state.camY += (state.player.y - state.camY) * Math.min(1, dt * 4.5);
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
  drawQuestTracker(g, state);
  drawCompass(g, state, width);
  drawMinimap(g, state, width);
  drawStatusBars(g, state, height);
  drawControlsHint(g, state, width, height);
  drawBanner(g, state.banner, width);
  drawPrompt(g, state.dialogue ? '' : state.prompt, width, height);
  drawDialogue(g, state.dialogue, width, height);
  if (state.mapOpen) drawBigMap(g, state, width, height);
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
