// The keeper's second life in the vale: Miso the companion cat who trots at
// your heels and smells what is hidden, ten buried treasure caches she can
// sniff out, and the lantern-cart time trial around the whole valley road
// loop. This module is the data and the small pure helpers; main.js owns the
// state changes, render.js draws them and hud.js marks them on the maps.
import { distance } from './random.js';

/** Miso starts beside the keeper in Lantern Village, ready to follow. */
export function makeMiso() {
  return {
    x: 668, y: 1646, vx: 0, vy: 0, facing: 1, moving: false,
    bubble: '', bubbleTimer: 0, senseTimer: 0, petCooldown: 0, hearts: [],
  };
}

// How far Miso's nose reaches: a clue lands on the map from afar, the
// excited "!" bubble only once the hiding place is properly close.
export const CLUE_RADIUS = 520;
export const SENSE_RADIUS = 360;
export const SHARD_SENSE_RADIUS = 320;

// Ten caches buried where the roads bend and the landmarks watch. Each pays
// coins; three hold something extra for a keeper who digs that far.
export const TREASURES = [
  { id: 'treasure-village', name: 'Village Garden Cache', x: 545, y: 1710, coins: 40 },
  { id: 'treasure-pinewood', name: 'Pinewood Hollow Cache', x: 820, y: 610, coins: 55 },
  { id: 'treasure-northwood', name: 'Northwood Cache', x: 1500, y: 430, coins: 70 },
  { id: 'treasure-lighthouse', name: 'Lighthouse Shore Cache', x: 2520, y: 980, coins: 65 },
  { id: 'treasure-ridge', name: 'Ember Ridge Cache', x: 2960, y: 640, coins: 90,
    bonus: 'hearts', bonusText: 'a warm tonic — hearts fully mended' },
  { id: 'treasure-castle', name: 'Castle Ruins Cache', x: 3160, y: 1080, coins: 85,
    bonus: 'meal', bonusText: 'preserved festival buns — paws quickened' },
  { id: 'treasure-sakura', name: 'Sakura Grove Cache', x: 2460, y: 1460, coins: 60,
    bonus: 'koi', bonusText: 'a pickled sakura koi for the bag' },
  { id: 'treasure-harbour', name: 'Firefly Harbour Cache', x: 2280, y: 2050, coins: 55 },
  { id: 'treasure-windmill', name: 'Windmill Fields Cache', x: 940, y: 2180, coins: 50 },
  { id: 'treasure-meadow', name: 'Lantern Meadow Cache', x: 1660, y: 1780, coins: 75 },
];

export function treasureById(id) {
  return TREASURES.find((t) => t.id === id) || null;
}

/** The closest cache still in the ground, or null once all ten are dug. */
export function nearestUndugTreasure(state, x = state.player.x, y = state.player.y) {
  let best = null;
  for (const t of TREASURES) {
    if (state.treasuresDug.includes(t.id)) continue;
    const d = distance(x, y, t.x, t.y);
    if (!best || d < best.d) best = { treasure: t, d };
  }
  return best;
}

// The cart time trial: chequered flags on the plaza's north road, eight
// checkpoint pillars around the valley loop — north fork, the lake bridge,
// the lighthouse, down through sakura to the harbour — then home past the
// windmill to the flags. Roads are faster than grass, so the racing line is
// the road itself; cutting corners is allowed and sometimes wise.
export const RACE_START = { x: 760, y: 1400, name: 'Lantern Cart Time Trial' };
export const RACE_CHECKPOINTS = [
  { name: 'North Fork', x: 700, y: 1080 },
  { name: 'Lake West', x: 1210, y: 960 },
  { name: 'Bridge Mid', x: 1760, y: 960 },
  { name: 'Lighthouse', x: 2330, y: 900 },
  { name: 'Sakura Fork', x: 2640, y: 1280 },
  { name: 'Sakura Shrine', x: 2640, y: 1620 },
  { name: 'Harbour Fork', x: 2320, y: 1960 },
  { name: 'Firefly Harbour', x: 2060, y: 2190 },
];
// The loop is ~5,140px of road; a cart tops out at 520px/s but steering,
// corners and the grassy home stretch make a clean run ~30–40s. The clock
// allows three times that before calling the trial off.
export const RACE_TIMEOUT = 120;      // seconds before the trial is called off
export const CHECKPOINT_RADIUS = 128; // generous: a cart at speed is wide
export const RACE_START_RADIUS = 158;

/** Where the racer must go next: a checkpoint, then the finish flags. */
export function raceTarget(race) {
  if (!race) return null;
  if (race.next < RACE_CHECKPOINTS.length) {
    const cp = RACE_CHECKPOINTS[race.next];
    return { x: cp.x, y: cp.y, name: cp.name, finish: false };
  }
  return { x: RACE_START.x, y: RACE_START.y, name: 'Finish flags', finish: true };
}

/** 83.4 -> "1:23.4"; null (no best yet) -> "—". */
export function formatRaceTime(seconds) {
  if (seconds == null || !Number.isFinite(seconds)) return '—';
  const tenths = Math.round(seconds * 10);
  const mins = Math.floor(tenths / 600);
  const secs = (tenths - mins * 600) / 10;
  return `${mins}:${secs.toFixed(1).padStart(4, '0')}`;
}

/**
 * Finishing pays for the drive and for beating the clock: 80 coins for
 * finishing, plus a speed bonus of up to 80 more — the full bonus at 28s
 * or under (a near-perfect run), fading linearly to none by 88s.
 */
export function raceReward(seconds) {
  const bonus = Math.max(0, Math.min(80, Math.round((88 - seconds) * 4 / 3)));
  return 80 + bonus;
}
