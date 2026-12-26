// Progress lives in localStorage: chapter, coins, shards, lit shrines, the
// fish in your bag and journal, achievements and where you left off, so
// Continue picks the journey up where you stopped.
import { SAVE_KEY } from './config.js';

export function saveGame(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      chapter: state.chapter, coins: state.coins, shards: state.shards,
      fireflies: state.fireflies, gears: state.gears, shrinesLit: state.shrinesLit,
      discovered: state.discovered, x: Math.round(state.player.x), y: Math.round(state.player.y),
      playSeconds: Math.round(state.playSeconds),
      fishBag: state.fishBag, fishCodex: state.fishCodex, fishTotal: state.fishTotal,
      mealsCooked: state.mealsCooked, wispsScattered: state.wispsScattered,
      achievements: state.achievements, hearts: state.hearts,
      skyRings: state.skyRings, flights: state.flights, flying: Boolean(state.flying),
      balloonX: Math.round(state.balloon.x), balloonY: Math.round(state.balloon.y),
      hasCast: state.hasCast, seenMap: state.seenMap, guideRewarded: state.guideRewarded,
      treasuresDug: state.treasuresDug, treasureClues: state.treasureClues,
      raceBest: state.raceBest, racesFinished: state.racesFinished,
      misoPets: state.misoPets,
      commissionsDone: state.commissionsDone, activeCommission: state.activeCommission,
      derbyBest: state.derbyBest, derbiesPlayed: state.derbiesPlayed,
      derbyWins: state.derbyWins, derbyMedals: state.derbyMedals,
      crafts: state.crafts, tonicsDrunk: state.tonicsDrunk,
      gardenPlots: state.gardenPlots, gardenSeed: state.gardenSeed,
      cropsPlanted: state.cropsPlanted, cropsHarvested: state.cropsHarvested,
      cropKinds: state.cropKinds,
      waystonesLit: state.waystonesLit, waystoneTravels: state.waystoneTravels,
    }));
  } catch { /* storage unavailable: the journey simply is not kept */ }
}
export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}
export function clearSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* nothing to clear */ }
}
