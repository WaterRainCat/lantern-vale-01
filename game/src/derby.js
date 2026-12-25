// The Lantern Fishing Derby: a ninety-second tournament that starts at the
// trophy board on Firefly Harbour dock. Every fish landed anywhere in the
// vale scores by rarity, consecutive catches build a combo, a species new to
// the journal pays a bonus, and rain — when the fish are biting anyway —
// pays half as much again. Three rival anglers fish the same clock, so the
// leaderboard moves while you cast: beat Pip, Keeper June and Rosa for the
// big purse, and chase the gold-medal score for the journal. This module is
// the data and the pure scoring helpers; main.js owns the state changes,
// render.js draws the board and hud.js runs the live leaderboard.

export const DERBY_BOARD = { x: 1918, y: 2208, name: 'Lantern Fishing Derby' };
export const DERBY_BOARD_RADIUS = 124;
export const DERBY_SECONDS = 90;

// Points by rarity: a harbour mackerel is honest work, a Golden Lanternfish
// at dusk can win the whole derby in one cast.
export const DERBY_POINTS = { Common: 40, Uncommon: 80, Rare: 160, Legendary: 400 };
export const DERBY_NEW_SPECIES_BONUS = 50;
export const DERBY_COMBO_STEP = 10;   // extra points per streak step…
export const DERBY_COMBO_CAP = 50;    // …up to this much
export const DERBY_RAIN_BONUS = 1.5;  // rain: fish bite, and points pour

// Medal thresholds for a finished derby, and the purse by final rank.
export const DERBY_MEDALS = [
  { id: 'gold', icon: '🥇', name: 'Gold', score: 850 },
  { id: 'silver', icon: '🥈', name: 'Silver', score: 600 },
  { id: 'bronze', icon: '🥉', name: 'Bronze', score: 350 },
];
export const DERBY_PURSE = [220, 140, 90, 40];

// The rivals fish the same ninety seconds at their own banks. Their scores
// climb in little surges (a catch every few seconds, like yours), ending
// near `final`: Pip is the one to beat, Rosa is beatable on a first try.
export const DERBY_RIVALS = [
  { id: 'pip', name: 'Pip the Fisher', icon: '🎣', final: 860, phase: 0.0 },
  { id: 'june', name: 'Keeper June', icon: '🧢', final: 700, phase: 2.1 },
  { id: 'rosa', name: 'Rosa the Baker', icon: '🧁', final: 540, phase: 4.2 },
];

/** A rival's score `elapsed` seconds into the derby (0..DERBY_SECONDS). */
export function rivalScore(rival, elapsed) {
  const t = Math.min(1, Math.max(0, elapsed / DERBY_SECONDS));
  // Mostly linear, with a gentle surge so the lead can change hands.
  const surge = 1 + 0.07 * Math.sin(elapsed * 0.32 + rival.phase) * (1 - t);
  return Math.round(rival.final * Math.min(1, t * surge));
}

/**
 * The live leaderboard: the keeper plus the three rivals at `elapsed`
 * seconds, best first. Ties keep the keeper ahead — the home crowd's call.
 */
export function derbyStandings(score, elapsed) {
  const rows = [
    { id: 'keeper', name: 'You, the Keeper', icon: '🐱', score, you: true },
    ...DERBY_RIVALS.map((r) => ({
      id: r.id, name: r.name, icon: r.icon, score: rivalScore(r, elapsed), you: false,
    })),
  ];
  return rows.sort((a, b) => (b.score - a.score) || (a.you ? -1 : 1));
}

/** 1-based rank of the keeper in the standings at `elapsed` seconds. */
export function derbyRank(score, elapsed) {
  return derbyStandings(score, elapsed).findIndex((r) => r.you) + 1;
}

/** The medal a finished score earns, or null below bronze. */
export function derbyMedal(score) {
  return DERBY_MEDALS.find((m) => score >= m.score) || null;
}

/** The next medal up from `score`, for "120 to silver" HUD lines. */
export function nextMedal(score) {
  const above = DERBY_MEDALS.filter((m) => score < m.score);
  return above.length ? above[above.length - 1] : null;
}

/**
 * Points for one landed fish: rarity base, plus the combo streak bonus and
 * the new-species bonus, with the whole catch worth half as much again in
 * the rain. Returns the total and the parts, so the catch card can show
 * its working.
 */
export function derbyPoints(species, { combo = 0, isNew = false, weather = 'clear' } = {}) {
  const base = DERBY_POINTS[species.rarity] || DERBY_POINTS.Common;
  const comboBonus = Math.min(DERBY_COMBO_CAP, Math.max(0, combo - 1) * DERBY_COMBO_STEP);
  const newBonus = isNew ? DERBY_NEW_SPECIES_BONUS : 0;
  const subtotal = base + comboBonus + newBonus;
  const rain = weather === 'rain';
  const total = rain ? Math.round(subtotal * DERBY_RAIN_BONUS) : subtotal;
  return { base, comboBonus, newBonus, rain, total };
}

/** 47 -> "0:47"; the derby clock counts down. */
export function formatDerbyTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** One short tracker line for a running derby. */
export function derbyLine(state) {
  const derby = state.derby;
  if (!derby) return '';
  const elapsed = DERBY_SECONDS - derby.timeLeft;
  const rank = derbyRank(derby.score, elapsed);
  return `🏆 Derby ${formatDerbyTime(derby.timeLeft)} · ${derby.score} pts · ` +
    `#${rank} of 4 · combo ×${derby.combo}`;
}
