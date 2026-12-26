// Fishing, cooking and the keeper's journal: where you can cast a line, what
// swims there (it depends on the water and the hour), the campfires where a
// catch becomes a meal, and the little achievements the journal keeps.
export const FISH_SPECIES = [
  { id: 'minnow', name: 'Lantern Minnow', icon: '🐟', rarity: 'Common', value: 8,
    colour: '#ffd166', waters: ['lake', 'pond', 'river', 'harbour', 'sakura'], hint: 'Any calm water' },
  { id: 'carp', name: 'Mirror Carp', icon: '🐠', rarity: 'Common', value: 14,
    colour: '#7fd1d8', waters: ['lake', 'harbour'], hint: 'Mirror Lake & the harbour' },
  { id: 'koi', name: 'Sakura Koi', icon: '🎏', rarity: 'Uncommon', value: 26,
    colour: '#f4a7c3', waters: ['sakura', 'river'], hint: 'Sakura pond & the river bend' },
  { id: 'perch', name: 'Ember Perch', icon: '🐡', rarity: 'Uncommon', value: 30,
    colour: '#e76f51', waters: ['lake', 'river'], hint: 'Warm lake shallows' },
  { id: 'mackerel', name: 'Harbour Mackerel', icon: '🐟', rarity: 'Uncommon', value: 24,
    colour: '#2ec4b6', waters: ['harbour'], hint: 'Off the Firefly Harbour dock' },
  { id: 'trout', name: 'Star Trout', icon: '✨', rarity: 'Rare', value: 55,
    colour: '#a0e6ff', waters: ['pond', 'river'], hint: 'Pinewood pond, clear water' },
  { id: 'eel', name: 'Moon Eel', icon: '🌙', rarity: 'Rare', value: 70,
    colour: '#9b5de5', waters: ['lake', 'harbour', 'sakura'], night: true, hint: 'Only after dark' },
  { id: 'golden', name: 'Golden Lanternfish', icon: '🏮', rarity: 'Legendary', value: 150,
    colour: '#ffbe2e', waters: ['lake', 'harbour', 'pond', 'sakura', 'river'],
    dusk: true, hint: 'A dusk legend in any water' },
];

// Stand on the bank or dock, cast to the ripple. `water` keys into the species
// table above, so each spot has its own catch pool.
export const FISHING_SPOTS = [
  { id: 'lake-south', name: 'Mirror Lake South Shore', water: 'lake',
    x: 1760, y: 1332, castX: 1760, castY: 1175 },
  { id: 'lighthouse-shore', name: 'Lighthouse Shore', water: 'lake',
    x: 2342, y: 1042, castX: 2195, castY: 1015 },
  { id: 'harbour-dock', name: 'Firefly Harbour Dock', water: 'harbour',
    x: 2060, y: 2262, castX: 2060, castY: 2395 },
  { id: 'river-bend', name: 'Lantern River Bend', water: 'river',
    x: 1905, y: 1695, castX: 2025, castY: 1675 },
  { id: 'pinewood-pond', name: 'Pinewood Pond', water: 'pond',
    x: 478, y: 925, castX: 372, castY: 898 },
  { id: 'sakura-pond', name: 'Sakura Pond', water: 'sakura',
    x: 2772, y: 1802, castX: 2892, castY: 1822 },
];

export const CAMPFIRES = [
  { id: 'village-fire', name: 'Village Campfire', x: 656, y: 1688 },
  { id: 'pinewood-fire', name: 'Pinewood Campfire', x: 700, y: 812 },
  { id: 'harbour-fire', name: 'Harbour Campfire', x: 2152, y: 2132 },
  { id: 'sakura-fire', name: 'Sakura Campfire', x: 2548, y: 1752 },
];

// How long a bite stays on the hook before it slips away (seconds). The
// HUD's reel-now bar drains over the same span.
export const BITE_WINDOW = 1.2;

export function speciesById(id) {
  return FISH_SPECIES.find((s) => s.id === id) || FISH_SPECIES[0];
}
export function spotById(id) {
  return FISHING_SPOTS.find((s) => s.id === id) || FISHING_SPOTS[0];
}
export function speciesKnown(state) {
  return FISH_SPECIES.filter((s) => (state.fishCodex?.[s.id] || 0) > 0).length;
}

/**
 * Roll a catch for a spot. Common fish dominate; the Moon Eel needs darkness,
 * and the Golden Lanternfish only rises in the dusk band — which is exactly
 * when the lanterns come on, so patient keepers fish at sunset. Rain stirs
 * the water: uncommon fish rise more often and the rare ones nearly twice
 * as often, so a shower is the derby angler's friend.
 */
export function rollFish(spot, darkness, dusk, rand = Math.random, weather = 'clear') {
  const pool = [];
  for (const s of FISH_SPECIES) {
    if (!s.waters.includes(spot.water)) continue;
    if (s.night && darkness < 0.42) continue;
    if (s.dusk && dusk < 0.45) continue;
    let weight = s.rarity === 'Common' ? 46
      : s.rarity === 'Uncommon' ? 22
      : s.rarity === 'Rare' ? 8 : 3;
    if (weather === 'rain') {
      if (s.rarity === 'Uncommon') weight *= 1.3;
      else if (s.rarity === 'Rare' || s.rarity === 'Legendary') weight *= 1.8;
    }
    pool.push([s, weight]);
  }
  if (!pool.length) return FISH_SPECIES[0];
  let total = 0;
  for (const [, w] of pool) total += w;
  let roll = rand() * total;
  for (const [s, w] of pool) {
    roll -= w;
    if (roll <= 0) return s;
  }
  return pool[pool.length - 1][0];
}

// The keeper's journal: small, honest goals across every system in the vale,
// each paying coins once. `check` reads the same state the HUD shows.
export const ACHIEVEMENTS = [
  { id: 'first-cast', icon: '🎣', name: 'First Cast', reward: 20,
    detail: 'Catch your first fish', check: (s) => s.fishTotal >= 1 },
  { id: 'four-species', icon: '📖', name: 'Pond Naturalist', reward: 60,
    detail: 'Record 4 fish species in the journal', check: (s) => speciesKnown(s) >= 4 },
  { id: 'all-species', icon: '🏮', name: 'Keeper of the Golden Fish', reward: 250,
    detail: 'Record all 8 fish species', check: (s) => speciesKnown(s) >= 8 },
  { id: 'camp-cook', icon: '🍲', name: 'Camp Cook', reward: 50,
    detail: 'Cook 3 meals at campfires', check: (s) => s.mealsCooked >= 3 },
  { id: 'cartographer', icon: '🗺️', name: 'Vale Cartographer', reward: 80,
    detail: 'Discover all 8 landmarks', check: (s) => s.discovered.length >= 8 },
  { id: 'shard-hunter', icon: '💎', name: 'Shard Hunter', reward: 90,
    detail: 'Gather 10 star shards', check: (s) => s.shards >= 10 },
  { id: 'wisp-warden', icon: '✨', name: 'Wisp Warden', reward: 70,
    detail: 'Scatter 10 shadow wisps', check: (s) => s.wispsScattered >= 10 },
  { id: 'festival', icon: '🎆', name: 'The Festival Returns', reward: 150,
    detail: 'Relight the great lantern', check: (s) => s.chapter >= 6 },
  { id: 'first-flight', icon: '🎈', name: 'First Flight', reward: 40,
    detail: 'Ride the festival balloon (G at its dock)', check: (s) => (s.flights || 0) >= 1 },
  { id: 'ring-keeper', icon: '⭕', name: 'Ring Keeper', reward: 90,
    detail: 'Thread 6 golden sky rings by balloon', check: (s) => (s.skyRings?.length || 0) >= 6 },
  { id: 'sky-keeper', icon: '🌤️', name: 'Keeper of the Sky', reward: 220,
    detail: 'Thread all 12 golden sky rings', check: (s) => (s.skyRings?.length || 0) >= 12 },
  { id: 'miso-friend', icon: '🐱', name: 'Miso’s Friend', reward: 50,
    detail: 'Pet Miso the companion cat 5 times (E beside her)',
    check: (s) => (s.misoPets || 0) >= 5 },
  { id: 'treasure-digger', icon: '💰', name: 'Treasure Digger', reward: 120,
    detail: 'Dig up 5 buried treasure caches (follow Miso’s nose)',
    check: (s) => (s.treasuresDug?.length || 0) >= 5 },
  { id: 'lantern-racer', icon: '🏁', name: 'Lantern Racer', reward: 100,
    detail: 'Finish the cart time trial at the plaza flags',
    check: (s) => (s.racesFinished || 0) >= 1 },
  { id: 'good-neighbour', icon: '📌', name: 'Good Neighbour', reward: 90,
    detail: 'Finish 3 notice-board commissions in the village',
    check: (s) => (s.commissionsDone?.length || 0) >= 3 },
  { id: 'festival-friend', icon: '🎆', name: 'Friend of the Festival', reward: 200,
    detail: 'Finish all 6 notice-board commissions',
    check: (s) => (s.commissionsDone?.length || 0) >= 6 },
  { id: 'derby-debut', icon: '🏆', name: 'Derby Debut', reward: 60,
    detail: 'Finish a Lantern Fishing Derby at the harbour board',
    check: (s) => (s.derbiesPlayed || 0) >= 1 },
  { id: 'derby-champion', icon: '🥇', name: 'Derby Champion', reward: 250,
    detail: 'Win the fishing derby — match or outscore Pip, June and Rosa',
    check: (s) => (s.derbyWins || 0) >= 1 },
  { id: 'first-craft', icon: '🔨', name: 'First Craft', reward: 60,
    detail: 'Craft an upgrade at the 🔨 Lantern Workshop in the village',
    check: (s) => (s.crafts?.length || 0) >= 1 },
  { id: 'master-keeper', icon: '🛠️', name: 'Master Keeper', reward: 300,
    detail: 'Craft all 6 Lantern Workshop upgrades',
    check: (s) => (s.crafts?.length || 0) >= 6 },
  { id: 'first-harvest', icon: '🌻', name: 'First Harvest', reward: 50,
    detail: 'Harvest a crop from the 🌻 Keeper’s Garden (E plant · R seed)',
    check: (s) => (s.cropsHarvested || 0) >= 1 },
  { id: 'vale-gardener', icon: '🧑‍🌾', name: 'Vale Gardener', reward: 200,
    detail: 'Harvest 12 crops of all 3 kinds in the Keeper’s Garden',
    check: (s) => (s.cropsHarvested || 0) >= 12 &&
      (s.cropKinds?.length || 0) >= 3 },
  { id: 'first-waystone', icon: '🌀', name: 'First Waystone', reward: 40,
    detail: 'Light a 🌀 waystone lantern (E) — lit waystones are fast travel',
    check: (s) => (s.waystonesLit?.length || 0) >= 1 },
  { id: 'vale-wayfarer', icon: '🧭', name: 'Vale Wayfarer', reward: 250,
    detail: 'Light all 8 🌀 waystone lanterns, one beside every landmark',
    check: (s) => (s.waystonesLit?.length || 0) >= 8 },
];
