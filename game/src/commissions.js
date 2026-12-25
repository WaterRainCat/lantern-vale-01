// The festival notice board east of the village plaza, and the six
// commissions pinned to it. One commission is active at a time, taken in
// order: deliveries are handed to a villager, the gathering jobs count fresh
// work done after accepting (a baseline snapshot, so old fish never count),
// and every finished commission is celebrated with fireworks. This module is
// the data and the pure progress helpers; main.js owns the state changes,
// render.js draws the board and the fireworks, hud.js tracks them.
import { distance } from './random.js';

export const NOTICE_BOARD = { x: 935, y: 1445, name: 'Festival Notice Board' };
export const NOTICE_BOARD_RADIUS = 124;

// counter: which state tally the job counts (null for a plain delivery).
// recipient: the villager who takes the hand-in, or null to report back to
// the board itself. goalCap: the job never asks for more than is left in
// the world (sky rings and treasure caches are finite).
export const COMMISSIONS = [
  { id: 'buns-for-toby', icon: '🧁', title: 'Buns for Toby', reward: 60,
    recipient: 'toby', recipientName: 'Toby', counter: null, goal: 0,
    task: 'Carry Rosa’s festival buns to Toby in Lantern Meadow',
    thanks: 'Warm buns! Rosa is the best. Tell her thanks, keeper!' },
  { id: 'fresh-catch-pip', icon: '🎣', title: 'A Fresh Catch for Pip', reward: 90,
    recipient: 'pip', recipientName: 'Pip the Fisher', counter: 'fishTotal', goal: 2,
    task: 'Catch 2 fish, then show Pip at Firefly Harbour',
    thanks: 'Two fresh ones! The harbour cats eat well tonight.' },
  { id: 'wisp-watch-oren', icon: '✨', title: 'Wisp Watch for Oren', reward: 110,
    recipient: 'oren', recipientName: 'Oren the Scout', counter: 'wispsScattered', goal: 3,
    task: 'Scatter 3 shadow wisps (Space flare), then tell Oren',
    thanks: 'Three wisps scattered? The ridge sleeps safer tonight.' },
  { id: 'buried-for-rosa', icon: '💰', title: 'Something Buried for Rosa', reward: 120,
    recipient: null, recipientName: 'the notice board', counter: 'treasuresDug', goal: 1,
    goalCap: (s) => Math.max(0, 10 - s.treasuresDug.length),
    task: 'Dig up 1 buried treasure cache (follow Miso’s nose)',
    thanks: 'A cache dug up and the board can tick it off. Lovely.' },
  { id: 'rings-for-june', icon: '⭕', title: 'Sky Rings for June', reward: 150,
    recipient: null, recipientName: 'the notice board', counter: 'skyRings', goal: 2,
    goalCap: (s) => Math.max(0, 12 - s.skyRings.length),
    task: 'Thread 2 golden sky rings by festival balloon (G)',
    thanks: 'Two more rings threaded — June saw them glow from the lake.' },
  { id: 'sparklers-for-elder', icon: '🎆', title: 'Sparklers for the Elder', reward: 180,
    recipient: 'elder', recipientName: 'Elder Maro', counter: null, goal: 0,
    task: 'Bring the festival sparklers to Elder Maro in the village',
    thanks: 'Sparklers, and every commission done. Light the sky, keeper!' },
];

export function commissionById(id) {
  return COMMISSIONS.find((c) => c.id === id) || null;
}

/**
 * The task line for a commission at its accepted goal. The capped jobs
 * (sky rings, treasure caches) may be accepted with a goal below the
 * printed one — even zero, when nothing is left in the world — so their
 * wording follows the actual goal instead of the board's nominal text,
 * matching the tracker's done/goal count.
 */
export function commissionTask(commission, goal = commission.goal) {
  if (commission.id === 'rings-for-june') {
    if (goal <= 0) return 'All sky rings already threaded — report back to the board';
    return `Thread ${goal} golden sky ring${goal === 1 ? '' : 's'} by festival balloon (G)`;
  }
  if (commission.id === 'buried-for-rosa') {
    if (goal <= 0) return 'All buried treasure caches already dug up — report back to the board';
    return `Dig up ${goal} buried treasure cache${goal === 1 ? '' : 's'} (follow Miso’s nose)`;
  }
  return commission.task;
}

/** The next commission on the board, or null once all six are done. */
export function nextCommission(state) {
  return COMMISSIONS.find((c) => !state.commissionsDone.includes(c.id)) || null;
}

function counterValue(state, commission) {
  if (!commission.counter) return 0;
  const value = state[commission.counter];
  return Array.isArray(value) ? value.length : (value || 0);
}

/**
 * Snapshot a commission as it is accepted: the counter baseline and the
 * goal, capped at what is left in the world — a keeper who already threaded
 * all twelve rings is not asked to thread a thirteenth.
 */
export function acceptCommission(state, commission) {
  const goal = commission.goalCap
    ? Math.min(commission.goal, commission.goalCap(state))
    : commission.goal;
  return { id: commission.id, baseline: counterValue(state, commission), goal };
}

/** Fresh progress toward the active commission: { done, goal, ready }. */
export function commissionProgress(state) {
  const active = state.activeCommission;
  if (!active) return null;
  const commission = commissionById(active.id);
  if (!commission) return null;
  if (!commission.counter) return { commission, done: 0, goal: 0, ready: true };
  const done = Math.max(0, counterValue(state, commission) - active.baseline);
  return { commission, done: Math.min(done, active.goal), goal: active.goal,
    ready: done >= active.goal };
}

/** One short tracker line for the active commission, with its distance. */
export function commissionLine(state) {
  const progress = commissionProgress(state);
  if (!progress) return '';
  const { commission, done, goal, ready } = progress;
  const target = commissionTarget(state);
  const metres = target
    ? ` · ${Math.round(distance(state.player.x, state.player.y, target.x, target.y) / 10)} m`
    : '';
  if (!commission.counter) {
    return `📌 ${commission.title} → ${commission.recipientName}${metres}`;
  }
  return ready
    ? `📌 ${commission.title} ✓ → ${commission.recipientName}${metres}`
    : `📌 ${commission.title} ${done}/${goal}${metres}`;
}

/**
 * Where the 📌 marker points: the recipient while a delivery (or a finished
 * gathering job) is being handed in, otherwise the place the work happens —
 * the board itself for the two report-back jobs, the recipient's home for
 * the others, so the marker always leads somewhere useful.
 */
export function commissionTarget(state) {
  const progress = commissionProgress(state);
  if (!progress) return null;
  const { commission } = progress;
  if (!commission.recipient) return { x: NOTICE_BOARD.x, y: NOTICE_BOARD.y };
  const villager = state.villagers.find((v) => v.id === commission.recipient);
  return villager ? { x: villager.x, y: villager.y } : { x: NOTICE_BOARD.x, y: NOTICE_BOARD.y };
}
