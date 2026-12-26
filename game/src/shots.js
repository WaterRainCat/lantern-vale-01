// Screenshot scenes behind ?shot=cover|drive|map|night. Each one puts the real
// game into a moment a player genuinely reaches — golden hour at the Lantern
// Workshop bench with the Keeper's Garden ripe in the lower-left, two
// upgrades already made and the village waystone burning at the east gate,
// racing the
// lantern-strung lake bridge at dusk under early fireworks, reading the
// valley map, and a rainy-night fishing derby off the harbour dock, live
// leaderboard and all, under a lit shrine and a firework burst — so the
// screenshots show the game itself, HUD and all.
// A frozen firework burst for the staged scenes: the same ring of sparks
// launchFireworks makes, laid out deterministically so captures match.
function stageBurst(state, cx, cy, colour, radius) {
  for (let i = 0; i < 44; i += 1) {
    const a = (i / 44) * Math.PI * 2;
    const r = radius * (0.72 + ((i * 37) % 10) / 34);
    state.fireworks.push({
      x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r * 0.82,
      vx: Math.cos(a) * 170, vy: Math.sin(a) * 150,
      life: 1.9, maxLife: 2.2, colour, size: 3.4,
    });
  }
}

export function stageShot(name, state) {
  state.screen = 'play';
  state.coins = 260; state.shards = 9; state.hearts = 5;
  state.fishBag = ['carp', 'koi', 'minnow'];
  state.fishCodex = { minnow: 4, carp: 3, koi: 1, perch: 1 };
  state.fishTotal = 9; state.mealsCooked = 2; state.wispsScattered = 4;
  state.achievements = ['first-cast', 'four-species', 'first-flight', 'miso-friend'];
  state.misoPets = 7;
  state.treasuresDug = ['treasure-pinewood', 'treasure-windmill'];
  state.treasureClues = ['treasure-pinewood', 'treasure-windmill', 'treasure-village',
    'treasure-meadow', 'treasure-sakura', 'treasure-harbour'];
  state.raceBest = 34.2; state.racesFinished = 2;
  // Two commissions done, the third (Wisp Watch) under way at 1/3 — the
  // tracker line, the board's ticked notes and the 📌 markers all show it.
  state.commissionsDone = ['buns-for-toby', 'fresh-catch-pip'];
  state.activeCommission = { id: 'wisp-watch-oren', baseline: 3, goal: 3 };
  // A derby record worth chasing: one silver, a best just shy of gold.
  state.derbyBest = 812; state.derbiesPlayed = 3; state.derbyWins = 0;
  state.derbyMedals = { gold: 0, silver: 1, bronze: 1 };
  // One workshop upgrade already crafted, so the bench lanterns, journal
  // stats and tracker line all agree the keeper has been spending coins.
  state.crafts = ['boots']; state.tonicsDrunk = 1;
  // The Keeper's Garden mid-season: a ripe pumpkin and berries glowing,
  // a watered melon leafing out, a sprout, an empty bed waiting for seed.
  state.gardenPlots = [
    { crop: 'pumpkin', growth: 1, watered: true, notified: true },
    { crop: 'melon', growth: 0.62, watered: true, notified: false },
    { crop: 'berry', growth: 0.22, watered: false, notified: false },
    { crop: 'berry', growth: 1, watered: true, notified: true },
    { crop: null, growth: 0, watered: false, notified: false },
    { crop: 'pumpkin', growth: 0.84, watered: true, notified: false },
  ];
  state.gardenSeed = 1; state.cropsPlanted = 11; state.cropsHarvested = 7;
  state.cropKinds = ['berry', 'pumpkin', 'melon'];
  // Five waystone lanterns lit — village, pinewood, lighthouse, windmill
  // and harbour — so the cover's east gate, the map's gold rings and the
  // night harbour all show the network mid-journey.
  state.waystonesLit = ['waystone-village', 'waystone-pinewood',
    'waystone-lighthouse', 'waystone-windmill', 'waystone-harbour'];
  state.waystoneTravels = 6;
  state.skyRings = ['ring-village', 'ring-pinewood', 'ring-northwood'];
  state.flights = 2; state.hasCast = true; state.seenMap = true;
  state.guideTimer = 0; state.guideRewarded = true;
  state.discovered = ['village', 'pinewood', 'lighthouse', 'windmill', 'sakura', 'harbour'];
  const villager = (id) => state.villagers.find((v) => v.id === id);
  if (name === 'garden') {
    // QA scene: the keeper standing in the garden's north half, on the
    // north row of beds — beds and fence are ground, so she must draw
    // over the soil, with only the sign and sunflowers sorting as props.
    state.chapter = 4; state.shrinesLit = [];
    state.player.x = 500; state.player.y = 1846; state.player.facing = 1;
    state.miso.x = 428; state.miso.y = 1896; state.miso.facing = 1;
    state.dayPhase = 0.46; state.weather = 'clear'; state.zoom = 0.95;
    state.camX = 500; state.camY = 1900;
  } else if (name === 'journal' || name === 'help' || name === 'title') {
    // QA scenes for the panels (not part of the submitted screenshot set).
    state.chapter = 4; state.shrinesLit = ['sakura'];
    state.player.x = 828; state.player.y = 1688;
    state.dayPhase = 0.46; state.weather = 'petals'; state.zoom = 0.99;
    state.camX = 772; state.camY = 1618;
    if (name === 'journal') state.journalOpen = true;
    if (name === 'help') { state.screen = 'help'; state.helpFrom = 'play'; }
    if (name === 'title') state.screen = 'title';
  } else if (name === 'fishing' || name === 'dock') {
    // QA scenes: the waiting card at the longest-named bank, and the dock
    // prompt where the Q fishing hint overlaps the shrine's E hint.
    state.chapter = 4; state.shrinesLit = ['sakura'];
    state.dayPhase = 0.46; state.weather = 'clear'; state.zoom = 0.99;
    if (name === 'fishing') {
      state.player.x = 1760; state.player.y = 1332;
      state.player.angle = -Math.PI / 2;
      state.fishing = { spotId: 'lake-south', spotName: 'Mirror Lake South Shore',
        phase: 'waiting', timer: 999 };
      state.camX = 1760; state.camY = 1240;
    } else {
      state.player.x = 2060; state.player.y = 2262;
      state.player.angle = Math.PI / 2;
      state.camX = 2044; state.camY = 2167;
    }
  } else if (name === 'waystone') {
    // QA scene: the travel panel at the lit village waystone — five
    // lanterns open as doors, three still sleeping.
    state.chapter = 4; state.shrinesLit = ['sakura'];
    state.player.x = 1150; state.player.y = 1792; state.player.facing = 1;
    state.miso.x = 1088; state.miso.y = 1818; state.miso.facing = 1;
    state.waystoneOpen = 'waystone-village';
    state.dayPhase = 0.46; state.weather = 'petals'; state.zoom = 0.95;
    state.camX = 1150; state.camY = 1700;
  } else if (name === 'drive') {
    // Dusk on the bridge: lantern strings overhead, lighthouse ahead, the
    // firefly boat below and the gold route running to Keeper June.
    state.chapter = 2; state.fireflies = 5;
    const cart = state.vehicles[0];
    cart.x = 1830; cart.y = 960; cart.angle = 0; cart.speed = 430;
    state.riding = cart;
    state.player.x = cart.x; state.player.y = cart.y;
    // Mid time trial: three checkpoints down, the lighthouse pillar ahead,
    // Miso riding shotgun with her ears in the wind.
    state.race = { next: 3, time: 11.8 };
    state.miso.x = cart.x + 30; state.miso.y = cart.y + 14; state.miso.facing = 1;
    const boat = state.vehicles[2];
    boat.x = 1660; boat.y = 1152; boat.angle = -0.5;
    state.dayPhase = 0.466; state.zoom = 0.94; state.nearPlace = 'lighthouse';
    state.weather = 'clear';
    state.banner = null; // the race HUD clock is the headline mid-trial
    stageBurst(state, 2090, 700, '#ef7aa0', 142);
    stageBurst(state, 2405, 648, '#ffcf5c', 108);
    state.camX = 1935; state.camY = 928;
  } else if (name === 'map') {
    state.chapter = 4; state.shrinesLit = ['sakura'];
    state.player.x = 2640; state.player.y = 1700;
    state.dayPhase = 0.3; state.weather = 'clear';
    state.mapOpen = true; state.nearPlace = 'sakura';
    state.race = { next: 5, time: 18.6 };
    state.miso.x = state.player.x - 62; state.miso.y = state.player.y + 26;
    state.camX = state.player.x; state.camY = state.player.y;
  } else if (name === 'night') {
    // A rainy midnight derby off the Firefly Harbour dock: forty-seven
    // seconds left, second place with a combo running, a bite on the line,
    // the trophy board and lit shrine behind, wisps drifting in.
    state.chapter = 4; state.shrinesLit = ['harbour', 'sakura'];
    state.player.x = 1968; state.player.y = 2262; state.player.facing = 1;
    state.player.angle = Math.PI / 2;
    state.fishing = { spotId: 'harbour-dock', spotName: 'Firefly Harbour Dock',
      phase: 'bite', timer: 0.72 };
    state.derby = { timeLeft: 47, score: 420, catches: 8, combo: 4 };
    state.nearPlace = 'harbour'; state.zoom = 1.08;
    state.miso.x = 1896; state.miso.y = 2296; state.miso.facing = 1;
    state.miso.bubble = '! 喵'; state.miso.bubbleTimer = 999;
    state.dayPhase = 0.74; state.weather = 'rain';
    state.banner = { icon: '🏆', title: 'Lantern Fishing Derby',
      sub: 'Rain pays ×1.5 — and something is biting', life: 999 };
    const cart = state.vehicles[1];
    cart.x = 2268; cart.y = 2318; cart.angle = -0.2;
    const pip = villager('pip'); pip.x = 1878; pip.y = 2188; pip.facing = 1;
    const miller = villager('miller'); miller.x = 1100; miller.y = 2050;
    state.wisps.forEach((w, i) => {
      // Stunned wisps hold their spots instead of hunting mid-screenshot.
      if (i < 3) { w.alive = true; w.stun = 9999; w.x = [2380, 2460, 2320][i]; w.y = [2050, 2210, 2370][i]; }
      else w.alive = false;
    });
    stageBurst(state, 2335, 2055, '#ffcf5c', 132);
    stageBurst(state, 1715, 2045, '#2ec4b6', 102);
    // camY sits at the world-edge clamp for this zoom, so the dock and the
    // bobber both stay in frame above the bite meter.
    state.camX = 2044; state.camY = 2167;
  } else { // cover: golden hour at the Lantern Workshop bench — two upgrades
    // already crafted (two bench lanterns lit), coins in hand for the
    // golden hook the tracker is naming, Miso supervising beside the bench,
    // the festival village and its lantern strings behind.
    state.chapter = 4; state.shrinesLit = [];
    state.coins = 640;
    state.crafts = ['boots', 'lantern'];
    state.tonicsDrunk = 1;
    state.player.x = 788; state.player.y = 1824; state.player.facing = 1;
    state.player.angle = -0.5; state.player.moving = false;
    state.miso.x = 726; state.miso.y = 1862; state.miso.facing = 1;
    state.miso.bubble = '! 喵'; state.miso.bubbleTimer = 999;
    state.miso.hearts = [
      { x: 706, y: 1792, vx: 0, life: 1 }, { x: 740, y: 1770, vx: 0, life: 0.9 },
      { x: 724, y: 1748, vx: 0, life: 0.8 },
    ];
    state.nearPlace = 'village'; state.zoom = 0.84;
    const cart = state.vehicles[0];
    cart.x = 1010; cart.y = 1608; cart.angle = 0.08;
    // Elder Maro west of the mosaic, Rosa at her stall, Sana visiting.
    const elder = villager('elder'); elder.x = 604; elder.y = 1548; elder.facing = 1;
    const rosa = villager('rosa'); rosa.x = 478; rosa.y = 1588; rosa.facing = 1;
    const sana = villager('sana'); sana.x = 598; sana.y = 1784; sana.facing = 1;
    const toby = villager('toby'); toby.x = 990; toby.y = 1668; toby.facing = -1;
    const miller = villager('miller'); miller.x = 1180; miller.y = 2180;
    state.dayPhase = 0.46; state.weather = 'petals';
    state.banner = { icon: '🔨', title: 'LANTERN VALE',
      sub: '🔨 Workshop · 🌻 garden ripe · 🌀 waystones · 🐱 Miso', life: 999 };
    // The bench sits low-centre; the plaza, great lantern and notice board
    // fill the frame above it. camY sits far enough south that both rows
    // of garden beds (south row bottom ≈1982) clear the bottom HUD.
    state.camX = 800; state.camY = 1752;
  }
  // Villagers hold their staged spots instead of wandering mid-screenshot.
  for (const v of state.villagers) {
    v.wander = 9999; v.tx = v.x; v.ty = v.y; v.moving = false;
  }
  state.routeTimer = 0;
}
