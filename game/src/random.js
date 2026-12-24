// A tiny seeded random source, so the valley is the same valley on every visit.
export function makeRandom(seed) {
  let state = seed >>> 0 || 1;
  return function next() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function randRange(rand, low, high) { return low + rand() * (high - low); }
export function pickFrom(rand, list) { return list[Math.floor(rand() * list.length) % list.length]; }
export function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
export function distance(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
export function lerp(a, b, t) { return a + (b - a) * t; }
