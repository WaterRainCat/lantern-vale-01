// The Keeper's Garden: six tilled plots south-west of the village plaza
// where coins become seeds and seeds become a harvest. The three crops are
// a real trade-off, none strictly best: berries turn over fastest and pay
// the best profit per minute (watered ≈43.7/min) but need replanting every
// ~41s and pay least per bed; pumpkins sit in the middle (≈39.2/min);
// melons pay the most per bed per trip (+65 profit) for the fewest visits,
// but the slowest rate (≈27.6/min) and the most coins locked up longest.
// Watering (or rain) speeds growth, ripe crops glow and call out on the
// tracker, and harvesting sells the crop on the spot. Growth only advances
// while the game is running — closing the page freezes every bed as saved.
export const GARDEN = { x: 500, y: 1900, name: "Keeper's Garden" };
export const GARDEN_SIGN = { x: 500, y: 1768 };
export const PLOT_RADIUS = 88;

export const CROPS = [
  { id: 'berry', icon: '🍓', name: 'Star Berries', seed: 10, sell: 40,
    growSeconds: 70, colour: '#ef7aa0',
    detail: 'quickest turnover, best rate' },
  { id: 'pumpkin', icon: '🎃', name: 'Moon Pumpkin', seed: 18, sell: 68,
    growSeconds: 130, colour: '#f4845f',
    detail: 'steady festival gold' },
  { id: 'melon', icon: '🍈', name: 'Festival Melon', seed: 30, sell: 95,
    growSeconds: 240, colour: '#7fc97f',
    detail: 'most per bed, fewest trips' },
];

// Two rows of three beds, south-west of the plaza — clear of the houses,
// the campfire and the workshop, and on the cover shot's lower-left.
export const PLOTS = [
  { id: 'plot-1', x: 388, y: 1852 }, { id: 'plot-2', x: 500, y: 1852 },
  { id: 'plot-3', x: 612, y: 1852 }, { id: 'plot-4', x: 388, y: 1948 },
  { id: 'plot-5', x: 500, y: 1948 }, { id: 'plot-6', x: 612, y: 1948 },
];

export function cropById(id) {
  return CROPS.find((c) => c.id === id) || null;
}

export function emptyPlot() {
  return { crop: null, growth: 0, watered: false, notified: false };
}

export function makeGardenPlots() {
  return PLOTS.map(() => emptyPlot());
}

/** Growth multiplier: a watered bed grows 1.7×, rain 2.2× (and waters). */
export function growthRate(plot, weather) {
  if (weather === 'rain') return 2.2;
  return plot.watered ? 1.7 : 1;
}

/** 0 empty · 1 sprout · 2 growing · 3 ripe. */
export function plotStage(plot) {
  if (!plot.crop) return 0;
  if (plot.growth >= 1) return 3;
  return plot.growth < 0.34 ? 1 : 2;
}

/** Seconds until ripe at the current rate (0 when ripe or empty). */
export function secondsToRipe(plot, weather) {
  const crop = cropById(plot.crop);
  if (!crop || plot.growth >= 1) return 0;
  return (1 - plot.growth) * crop.growSeconds / growthRate(plot, weather);
}

/**
 * Advance every bed by dt. Returns the crops that ripened this step (each
 * reported once, via the plot's notified flag) so main.js can announce them.
 */
export function stepGarden(state, dt) {
  const ripened = [];
  if (!Array.isArray(state.gardenPlots)) return ripened;
  for (const plot of state.gardenPlots) {
    const crop = cropById(plot.crop);
    if (!crop || plot.growth >= 1) continue;
    if (state.weather === 'rain') plot.watered = true;
    plot.growth = Math.min(1,
      plot.growth + dt * growthRate(plot, state.weather) / crop.growSeconds);
    if (plot.growth >= 1 && !plot.notified) {
      plot.notified = true;
      ripened.push(crop);
    }
  }
  return ripened;
}

export function ripeCount(state) {
  return (state.gardenPlots || []).filter((p) => plotStage(p) === 3).length;
}

export function growingCount(state) {
  return (state.gardenPlots || [])
    .filter((p) => p.crop && p.growth < 1).length;
}

/** Soonest seconds-to-ripe among growing beds, or null if none grow. */
export function nextRipeSeconds(state) {
  let best = null;
  for (const plot of state.gardenPlots || []) {
    if (!plot.crop || plot.growth >= 1) continue;
    const s = secondsToRipe(plot, state.weather);
    if (best == null || s < best) best = s;
  }
  return best;
}

/**
 * Rebuild garden state from a save: exactly six beds, only real crop ids,
 * growth clamped to 0..1 — older saves (no garden fields) and hand-edited
 * saves both come back as a clean, playable garden.
 */
export function sanitizeGarden(saved) {
  const raw = Array.isArray(saved?.gardenPlots) ? saved.gardenPlots : [];
  const plots = PLOTS.map((_, i) => {
    const p = raw[i];
    const crop = p && cropById(p.crop) ? p.crop : null;
    if (!crop) return emptyPlot();
    const growth = Number.isFinite(p.growth)
      ? Math.max(0, Math.min(1, p.growth)) : 0;
    return { crop, growth, watered: Boolean(p.watered),
      notified: growth >= 1 };
  });
  const kinds = Array.isArray(saved?.cropKinds)
    ? [...new Set(saved.cropKinds.filter((id) => cropById(id)))] : [];
  return {
    gardenPlots: plots,
    gardenSeed: Math.max(0, Math.min(CROPS.length - 1,
      saved?.gardenSeed | 0)),
    cropsPlanted: Math.max(0, saved?.cropsPlanted | 0),
    cropsHarvested: Math.max(0, saved?.cropsHarvested | 0),
    cropKinds: kinds,
  };
}
