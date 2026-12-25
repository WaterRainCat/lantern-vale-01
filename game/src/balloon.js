// The festival balloon and the sky rings: a second way to cross the vale.
// Board with G beside the balloon (it waits on its dock east of Lantern
// Village, and stays wherever you land it), steer with WASD high over the
// roads and the lake, and thread the twelve golden sky rings hung over the
// landmarks. Rings pay coins and feed the journal's sky honours; landing
// anywhere dry is allowed, so the balloon is also a shortcut home.
import { distance } from './random.js';
import { collideWorld, inLake, inPond, onBridge, onHarbourDock } from './world.js';

// The wooden dock east of the village plaza, in sight of the spawn point so
// a new keeper sees the balloon in the first screen.
export const BALLOON_DOCK = { x: 1085, y: 1395, name: 'Festival Balloon Dock' };

export const RING_REWARD = 30;

// How close the keeper must stand to climb aboard. The widest solid in the
// vale is the Ember Ridge peak (solid 117), which pushes a landing keeper
// to 133px from a balloon settled on its centre — the old 128px radius left
// that balloon stranded. 156 clears it with room to spare, and
// resolveLanding below guarantees the keeper is set down inside it.
export const BOARD_RADIUS = 156;

/** Deep water for a keeper on foot: the lake off its bridge, a pond off its dock. */
export function inDeepWater(x, y) {
  return Boolean((inLake(x, y, -6) && !onBridge(x, y)) ||
    (inPond(x, y, -6) && !onHarbourDock(x, y)));
}

/**
 * Settle a landing at (bx, by): nudge the balloon out of any solid centre it
 * came down on (a peak, the castle, a rooftop), then pick where the keeper
 * climbs out — the usual spot beside the basket if it is dry and in boarding
 * range, otherwise the nearest dry spot on a ring of candidates around the
 * basket. Collision can shove the keeper a long way when solids overlap
 * (193px among the Ember Ridge peaks), so the candidate search, not the
 * fixed offset, is what guarantees the balloon can always be re-boarded.
 * Returns the settled balloon position and the keeper's spot beside it.
 */
export function resolveLanding(bx, by, props) {
  let x = bx, y = by;
  for (const p of props) {
    if (!p.solid) continue;
    const d = distance(x, y, p.x, p.y);
    if (d >= p.solid) continue;
    if (d < 0.01) { x = p.x + p.solid; y = p.y; continue; }
    x = p.x + ((x - p.x) / d) * p.solid;
    y = p.y + ((y - p.y) / d) * p.solid;
  }
  const offsets = [[58, 26]];
  for (const r of [56, 84, 112, 140]) {
    for (let i = 0; i < 16; i += 1) {
      const a = (i / 16) * Math.PI * 2;
      offsets.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
  }
  let best = null;
  for (const [ox, oy] of offsets) {
    const [px, py] = collideWorld(x + ox, y + oy, 16, props, 'foot');
    if (inDeepWater(px, py)) continue;
    const d = distance(px, py, x, y);
    if (d <= 120) return { x, y, px, py };
    if (!best || d < best.d) best = { x, y, px, py, d };
  }
  // Every candidate was wet (a landing squeezed between waters): keep the
  // basket-side spot and let the shore collision sort the keeper out.
  if (!best) {
    const [px, py] = collideWorld(x + 58, y + 26, 16, props, 'foot');
    return { x, y, px, py };
  }
  return { x: best.x, y: best.y, px: best.px, py: best.py };
}

// One ring over each place worth seeing from the air, plus a few on the
// natural flight lines between them, so a first short hop already pays.
export const SKY_RINGS = [
  { id: 'ring-village', name: 'Village Ring', x: 560, y: 1240 },
  { id: 'ring-meadow', name: 'Meadow Ring', x: 1420, y: 1580 },
  { id: 'ring-pinewood', name: 'Pinewood Ring', x: 610, y: 620 },
  { id: 'ring-lake', name: 'Mirror Lake Ring', x: 1760, y: 860 },
  { id: 'ring-lighthouse', name: 'Lighthouse Ring', x: 2380, y: 720 },
  { id: 'ring-ridge', name: 'Ember Ridge Ring', x: 2810, y: 430 },
  { id: 'ring-castle', name: 'Castle Ring', x: 3020, y: 900 },
  { id: 'ring-sakura', name: 'Sakura Ring', x: 2640, y: 1500 },
  { id: 'ring-harbour', name: 'Harbour Ring', x: 2060, y: 2080 },
  { id: 'ring-windmill', name: 'Windmill Ring', x: 1180, y: 1880 },
  { id: 'ring-river', name: 'River Bend Ring', x: 1980, y: 1700 },
  { id: 'ring-northwood', name: 'Northwood Ring', x: 1500, y: 300 },
];

export function makeBalloon() {
  return {
    x: BALLOON_DOCK.x, y: BALLOON_DOCK.y,
    vx: 0, vy: 0, alt: 0, angle: -Math.PI / 2,
  };
}

/** The nearest ring the keeper has not threaded yet, or null when all are done. */
export function nearestSkyRing(state) {
  let best = null;
  for (const ring of SKY_RINGS) {
    if (state.skyRings.includes(ring.id)) continue;
    const d = distance(state.player.x, state.player.y, ring.x, ring.y);
    if (!best || d < best.d) best = { ring, d };
  }
  return best;
}
