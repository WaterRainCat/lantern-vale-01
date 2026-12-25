// The valley itself: landmarks, the road graph, generated trees and houses,
// water and collision tests, and route-finding along the roads.
import { WORLD } from './config.js';
import { makeRandom, randRange, pickFrom, distance } from './random.js';

export const LAKE = { x: 1760, y: 960, rx: 540, ry: 335 };
export const BRIDGE = { x1: 1210, x2: 2320, y: 960, half: 46 };
// Smaller waters you fish from the bank: two ponds and the harbour bay.
export const PONDS = [
  { id: 'pinewood', x: 368, y: 898, rx: 118, ry: 82 },
  { id: 'sakura', x: 2896, y: 1824, rx: 132, ry: 90 },
  { id: 'harbour-bay', x: 2060, y: 2436, rx: 380, ry: 132 },
];
export function inPond(x, y, pad = 0) {
  return PONDS.find((pond) => {
    const dx = (x - pond.x) / (pond.rx + pad), dy = (y - pond.y) / (pond.ry + pad);
    return dx * dx + dy * dy < 1;
  }) || null;
}
export function onHarbourDock(x, y) {
  return x > 1952 && x < 2228 && y > 2232 && y < 2292;
}

export const LANDMARKS = [
  { id: 'village', name: 'Lantern Village', x: 700, y: 1520, icon: '🏮', tint: '#f7d774' },
  { id: 'pinewood', name: 'Pinewood Hollow', x: 610, y: 700, icon: '🌲', tint: '#7fc97f' },
  { id: 'lighthouse', name: 'Mirror Lake Lighthouse', x: 2380, y: 850, icon: '🗼', tint: '#ffd166' },
  { id: 'windmill', name: 'Windmill Fields', x: 1180, y: 2010, icon: '🌾', tint: '#e9c46a' },
  { id: 'sakura', name: 'Sakura Shrine', x: 2640, y: 1640, icon: '🌸', tint: '#f4a7c3' },
  { id: 'ridge', name: 'Ember Ridge', x: 2810, y: 430, icon: '⛰', tint: '#e5989b' },
  { id: 'castle', name: 'Old Castle Ruins', x: 3020, y: 900, icon: '🏰', tint: '#b8b8d0' },
  { id: 'harbour', name: 'Firefly Harbour', x: 2060, y: 2210, icon: '⚓', tint: '#7fd1d8' },
];

// Road graph nodes; edges are the roads drawn on the ground and used for routes.
export const ROAD_NODES = {
  village: [700, 1520], northFork: [700, 1080], pinewood: [610, 730],
  lakeWest: [1210, 960], bridgeMid: [1760, 960], lighthouse: [2330, 900],
  ridgeFork: [2660, 720], ridge: [2800, 460], castle: [3000, 920],
  sakuraFork: [2640, 1280], sakura: [2640, 1620], harbourFork: [2320, 1960],
  harbour: [2060, 2190], southFork: [1040, 1780], windmill: [1180, 1990],
  meadow: [1520, 1620], shoreSouth: [1760, 1420],
};
export const ROAD_EDGES = [
  ['village', 'northFork'], ['northFork', 'pinewood'], ['northFork', 'lakeWest'],
  ['lakeWest', 'bridgeMid'], ['bridgeMid', 'lighthouse'], ['lighthouse', 'ridgeFork'],
  ['ridgeFork', 'ridge'], ['ridgeFork', 'castle'], ['castle', 'sakuraFork'],
  ['ridgeFork', 'sakuraFork'], ['sakuraFork', 'sakura'], ['sakura', 'harbourFork'],
  ['harbourFork', 'harbour'], ['harbour', 'windmill'], ['windmill', 'southFork'],
  ['southFork', 'village'], ['southFork', 'meadow'], ['meadow', 'shoreSouth'],
  ['shoreSouth', 'lakeWest'], ['meadow', 'harbourFork'], ['village', 'meadow'],
];

export function roadCurve(a, b) {
  // A gentle bow so roads feel hand-laid rather than ruled.
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const bow = Math.min(90, len * 0.14) * (((a[0] + b[1]) % 3) - 1 || 1);
  return [mx - (dy / len) * bow, my + (dx / len) * bow];
}
export function pointOnRoad(a, b, t) {
  const c = roadCurve(a, b), u = 1 - t;
  return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0],
          u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]];
}
export function nearestRoadDistance(x, y) {
  let best = Infinity;
  for (const [na, nb] of ROAD_EDGES) {
    const a = ROAD_NODES[na], b = ROAD_NODES[nb];
    for (let i = 0; i <= 10; i += 1) {
      const p = pointOnRoad(a, b, i / 10);
      best = Math.min(best, distance(x, y, p[0], p[1]));
    }
  }
  return best;
}

/** Shortest route along the road graph from (x,y) to (tx,ty), as world points. */
export function findRoute(x, y, tx, ty) {
  const names = Object.keys(ROAD_NODES);
  const nearest = (px, py) => names.reduce((best, n) =>
    distance(px, py, ROAD_NODES[n][0], ROAD_NODES[n][1]) <
    distance(px, py, ROAD_NODES[best][0], ROAD_NODES[best][1]) ? n : best, names[0]);
  const start = nearest(x, y), goal = nearest(tx, ty);
  const dist = { [start]: 0 }, prev = {}, open = new Set(names);
  while (open.size) {
    let cur = null;
    for (const n of open) if (dist[n] !== undefined && (cur === null || dist[n] < dist[cur])) cur = n;
    if (cur === null || cur === goal) break;
    open.delete(cur);
    for (const [a, b] of ROAD_EDGES) {
      const other = a === cur ? b : b === cur ? a : null;
      if (!other || !open.has(other)) continue;
      const w = distance(...ROAD_NODES[cur], ...ROAD_NODES[other]);
      if (dist[other] === undefined || dist[cur] + w < dist[other]) {
        dist[other] = dist[cur] + w; prev[other] = cur;
      }
    }
  }
  const chain = [goal];
  while (chain[0] !== start && prev[chain[0]]) chain.unshift(prev[chain[0]]);
  // Sample each road's curve so the gold route hugs the road as drawn, instead
  // of cutting straight chords across the bends.
  const points = [[x, y]];
  for (let i = 0; i < chain.length; i += 1) {
    if (i === 0) { points.push(ROAD_NODES[chain[0]]); continue; }
    const a = ROAD_NODES[chain[i - 1]], b = ROAD_NODES[chain[i]];
    for (let s = 1; s <= 8; s += 1) points.push(pointOnRoad(a, b, s / 8));
  }
  points.push([tx, ty]);
  return points.filter((p, i) => i === 0 || i === points.length - 1 ||
    distance(p[0], p[1], points[i - 1][0], points[i - 1][1]) > 34);
}

export function inLake(x, y, pad = 0) {
  const dx = (x - LAKE.x) / (LAKE.rx + pad), dy = (y - LAKE.y) / (LAKE.ry + pad);
  return dx * dx + dy * dy < 1;
}
export function onBridge(x, y) {
  return x > BRIDGE.x1 - 30 && x < BRIDGE.x2 + 30 && Math.abs(y - BRIDGE.y) < BRIDGE.half;
}

// ---- generated scenery ------------------------------------------------------
const HOUSE_SPOTS = [
  [560, 1400, '#e76f51'], [850, 1410, '#2a9d8f'], [540, 1620, '#e9c46a'],
  [870, 1630, '#9b5de5'], [700, 1320, '#f15bb5'], [980, 1520, '#00bbf9'],
  [430, 1520, '#f4845f'], [2280, 760, '#e76f51'], [1030, 1900, '#2a9d8f'],
  [1330, 2110, '#e9c46a'], [1960, 2100, '#f15bb5'], [2180, 2300, '#00bbf9'],
  [2520, 1560, '#ef7aa0'], [2760, 1740, '#e76f51'],
];

export function buildScenery(seed = 20261224) {
  const rand = makeRandom(seed);
  const props = [];
  for (const [x, y, colour] of HOUSE_SPOTS) {
    props.push({ kind: 'house', x, y, colour, scale: randRange(rand, 0.9, 1.15), solid: 52 });
  }
  const forests = [
    { x: 610, y: 700, r: 430, kind: 'pine', n: 150 }, { x: 300, y: 1100, r: 300, kind: 'pine', n: 70 },
    { x: 2640, y: 1640, r: 380, kind: 'sakura', n: 90 }, { x: 1500, y: 300, r: 520, kind: 'oak', n: 90 },
    { x: 900, y: 2300, r: 420, kind: 'oak', n: 60 }, { x: 3100, y: 1900, r: 380, kind: 'pine', n: 70 },
    { x: 300, y: 300, r: 360, kind: 'pine', n: 70 }, { x: 1750, y: 1750, r: 300, kind: 'oak', n: 40 },
  ];
  for (const f of forests) {
    for (let i = 0; i < f.n; i += 1) {
      const a = rand() * Math.PI * 2, r = Math.sqrt(rand()) * f.r;
      const x = f.x + Math.cos(a) * r, y = f.y + Math.sin(a) * r * 0.8;
      if (x < 60 || y < 60 || x > WORLD.width - 60 || y > WORLD.height - 60) continue;
      if (inLake(x, y, 30) || inPond(x, y, 26) || nearestRoadDistance(x, y) < 62) continue;
      if (LANDMARKS.some((l) => distance(x, y, l.x, l.y) < 205)) continue;
      props.push({ kind: f.kind, x, y, scale: randRange(rand, 0.75, 1.45),
        hue: rand(), solid: 15 });
    }
  }
  // Ember Ridge peaks and scattered rocks.
  const peaks = [[2810, 400, 1.5], [2620, 300, 1.1], [3020, 300, 1.25], [2920, 560, 0.95],
    [2560, 520, 0.8], [3160, 520, 1.0], [2700, 150, 1.2], [3100, 140, 1.35]];
  for (const [x, y, s] of peaks) props.push({ kind: 'peak', x, y, scale: s, solid: 78 * s });
  for (let i = 0; i < 90; i += 1) {
    const x = randRange(rand, 80, WORLD.width - 80), y = randRange(rand, 80, WORLD.height - 80);
    if (inLake(x, y, 10) || inPond(x, y, 10) || nearestRoadDistance(x, y) < 55) continue;
    props.push({ kind: 'rock', x, y, scale: randRange(rand, 0.5, 1.3), hue: rand(), solid: 16 });
  }
  // Lantern posts along every road: the valley's signature, lit at dusk.
  for (const [na, nb] of ROAD_EDGES) {
    const a = ROAD_NODES[na], b = ROAD_NODES[nb];
    const steps = Math.max(2, Math.floor(distance(a[0], a[1], b[0], b[1]) / 300));
    for (let i = 1; i < steps; i += 1) {
      const p = pointOnRoad(a, b, i / steps), q = pointOnRoad(a, b, i / steps + 0.02);
      const side = i % 2 ? 1 : -1, dx = q[0] - p[0], dy = q[1] - p[1];
      const len = Math.hypot(dx, dy) || 1;
      props.push({ kind: 'lamp', x: p[0] - (dy / len) * 52 * side,
        y: p[1] + (dx / len) * 52 * side, scale: 1, solid: 8 });
    }
  }
  // The tall landmarks you navigate by.
  props.push({ kind: 'lighthouse', x: 2380, y: 820, scale: 1, solid: 46 });
  props.push({ kind: 'windmill', x: 1180, y: 1980, scale: 1, solid: 44 });
  props.push({ kind: 'castle', x: 3020, y: 880, scale: 1, solid: 95 });
  props.push({ kind: 'greatLantern', x: 700, y: 1520, scale: 1, solid: 34 });
  for (const [x, y] of [[2640, 1640], [2810, 500], [2060, 2210]]) {
    props.push({ kind: 'shrine', x, y, scale: 1, solid: 30 });
  }
  const flowers = [];
  for (let i = 0; i < 700; i += 1) {
    const x = randRange(rand, 40, WORLD.width - 40), y = randRange(rand, 40, WORLD.height - 40);
    if (inLake(x, y) || inPond(x, y) || nearestRoadDistance(x, y) < 40) continue;
    flowers.push({ x, y, colour: pickFrom(rand, ['#fff3b0', '#f4a7c3', '#ffffff', '#cdb4db', '#ffd166']) });
  }
  return { props, flowers };
}

/** Push a circle out of solid scenery and water; returns the corrected position. */
export function collideWorld(x, y, radius, props, mode) {
  x = Math.max(46, Math.min(WORLD.width - 46, x));
  y = Math.max(46, Math.min(WORLD.height - 46, y));
  if (mode !== 'boat' && inLake(x, y, -6) && !onBridge(x, y)) {
    // Slide back toward the nearest shore point on the lake ellipse.
    const a = Math.atan2((y - LAKE.y) / LAKE.ry, (x - LAKE.x) / LAKE.rx);
    x = LAKE.x + Math.cos(a) * (LAKE.rx + 4);
    y = LAKE.y + Math.sin(a) * (LAKE.ry + 4);
  }
  const pond = mode !== 'boat' ? inPond(x, y, -6) : null;
  if (pond && !onHarbourDock(x, y)) {
    const a = Math.atan2((y - pond.y) / pond.ry, (x - pond.x) / pond.rx);
    x = pond.x + Math.cos(a) * (pond.rx + 4);
    y = pond.y + Math.sin(a) * (pond.ry + 4);
  }
  if (mode === 'boat' && !inLake(x, y, 26)) {
    const a = Math.atan2((y - LAKE.y) / LAKE.ry, (x - LAKE.x) / LAKE.rx);
    x = LAKE.x + Math.cos(a) * (LAKE.rx + 18);
    y = LAKE.y + Math.sin(a) * (LAKE.ry + 18);
  }
  for (const p of props) {
    if (!p.solid) continue;
    const d = distance(x, y, p.x, p.y), min = p.solid + radius;
    if (d > 0.01 && d < min) {
      x = p.x + ((x - p.x) / d) * min;
      y = p.y + ((y - p.y) / d) * min;
    }
  }
  return [x, y];
}
