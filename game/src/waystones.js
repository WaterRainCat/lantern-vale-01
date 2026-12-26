// The Waystone Lanterns: eight ancient stone lanterns, one beside every
// landmark, that the keeper relights one by one. A waystone can only be
// lit by standing at it — the first journey to each landmark is still made
// on foot, by cart, by boat or by balloon — but once lit, every lit
// waystone is a door to every other: press E at one and step out beside
// another, Miso and all. It is the vale's fast-travel network, earned
// landmark by landmark, and it never runs during a cart time trial or a
// fishing derby, where the clock is the whole point.
export const WAYSTONE_RADIUS = 118;
export const WAYSTONE_LIGHT_REWARD = 20;

export const WAYSTONES = [
  { id: 'waystone-village', landmark: 'village', icon: '🏮',
    name: 'Lantern Village', x: 1150, y: 1700,
    note: 'the east meadow gate' },
  { id: 'waystone-pinewood', landmark: 'pinewood', icon: '🌲',
    name: 'Pinewood Hollow', x: 800, y: 620,
    note: 'east of the firefly shade' },
  { id: 'waystone-lighthouse', landmark: 'lighthouse', icon: '🗼',
    name: 'Mirror Lake Lighthouse', x: 2500, y: 940,
    note: 'past Keeper June’s door' },
  { id: 'waystone-windmill', landmark: 'windmill', icon: '🌾',
    name: 'Windmill Fields', x: 1000, y: 2080,
    note: 'in the wheat, south-west of the mill' },
  { id: 'waystone-sakura', landmark: 'sakura', icon: '🌸',
    name: 'Sakura Shrine', x: 2460, y: 1720,
    note: 'west of the blossom grove' },
  { id: 'waystone-ridge', landmark: 'ridge', icon: '⛰',
    name: 'Ember Ridge', x: 2620, y: 640,
    note: 'below the shrine peaks' },
  { id: 'waystone-castle', landmark: 'castle', icon: '🏰',
    name: 'Old Castle Ruins', x: 2840, y: 980,
    note: 'at the ruined west gate' },
  { id: 'waystone-harbour', landmark: 'harbour', icon: '⚓',
    name: 'Firefly Harbour', x: 2290, y: 2085,
    note: 'north-east of the dock' },
];

export function waystoneById(id) {
  return WAYSTONES.find((w) => w.id === id) || null;
}

export function isWaystoneLit(state, id) {
  return Array.isArray(state.waystonesLit) && state.waystonesLit.includes(id);
}

export function waystonesLitCount(state) {
  return WAYSTONES.filter((w) => isWaystoneLit(state, w.id)).length;
}

/** The nearest waystone the keeper has not lit yet, for compass and HUD. */
export function nearestUnlitWaystone(state) {
  let best = null;
  for (const w of WAYSTONES) {
    if (isWaystoneLit(state, w.id)) continue;
    const d = Math.hypot(w.x - state.player.x, w.y - state.player.y);
    if (!best || d < best.d) best = { waystone: w, d };
  }
  return best;
}

/**
 * Rebuild waystone state from a save: only real waystone ids, no
 * duplicates — older saves (no waystone fields) and hand-edited saves
 * both come back as a clean, playable network.
 */
export function sanitizeWaystones(saved) {
  return {
    waystonesLit: Array.isArray(saved?.waystonesLit)
      ? [...new Set(saved.waystonesLit.filter((id) => waystoneById(id)))] : [],
    waystoneTravels: Math.max(0, saved?.waystoneTravels | 0),
  };
}
