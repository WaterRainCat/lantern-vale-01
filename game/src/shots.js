// Screenshot scenes behind ?shot=cover|drive|map|night. Each one puts the real
// game into a moment a player genuinely reaches — golden hour in the festival
// village with Miso, the time-trial flags and a treasure clue, racing the
// lantern-strung lake bridge at dusk, reading the valley map, and night
// fishing off the harbour dock under a lit shrine — so the screenshots show
// the game itself, HUD and all.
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
  state.skyRings = ['ring-village', 'ring-pinewood', 'ring-northwood'];
  state.flights = 2; state.hasCast = true; state.seenMap = true;
  state.guideTimer = 0; state.guideRewarded = true;
  state.discovered = ['village', 'pinewood', 'lighthouse', 'windmill', 'sakura', 'harbour'];
  const villager = (id) => state.villagers.find((v) => v.id === id);
  if (name === 'journal' || name === 'help' || name === 'title') {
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
    // Midnight fishing off the Firefly Harbour dock: a bite on the line, the
    // lit shrine and campfire behind, wisps drifting in, lanterns rising.
    state.chapter = 4; state.shrinesLit = ['harbour', 'sakura'];
    state.player.x = 1968; state.player.y = 2262; state.player.facing = 1;
    state.player.angle = Math.PI / 2;
    state.fishing = { spotId: 'harbour-dock', spotName: 'Firefly Harbour Dock',
      phase: 'bite', timer: 0.72 };
    state.nearPlace = 'harbour'; state.zoom = 1.08;
    state.miso.x = 1896; state.miso.y = 2296; state.miso.facing = 1;
    state.miso.bubble = '! 喵'; state.miso.bubbleTimer = 999;
    state.dayPhase = 0.74; state.weather = 'clear';
    state.banner = { icon: '⚓', title: 'Firefly Harbour',
      sub: 'Two shrines lit — and something is biting', life: 999 };
    const cart = state.vehicles[1];
    cart.x = 2268; cart.y = 2318; cart.angle = -0.2;
    const pip = villager('pip'); pip.x = 1878; pip.y = 2188; pip.facing = 1;
    const miller = villager('miller'); miller.x = 1100; miller.y = 2050;
    state.wisps.forEach((w, i) => {
      // Stunned wisps hold their spots instead of hunting mid-screenshot.
      if (i < 3) { w.alive = true; w.stun = 9999; w.x = [2380, 2460, 2320][i]; w.y = [2050, 2210, 2370][i]; }
      else w.alive = false;
    });
    // camY sits at the world-edge clamp for this zoom, so the dock and the
    // bobber both stay in frame above the bite meter.
    state.camX = 2044; state.camY = 2167;
  } else { // cover: golden hour in the festival plaza — the keeper and Miso
    // out on the open mosaic south of the great lantern (clear of every
    // house), the time-trial flags behind them, a treasure clue glowing by
    // the garden, the cart and the docked balloon waiting either side
    state.chapter = 4; state.shrinesLit = [];
    state.player.x = 728; state.player.y = 1588; state.player.facing = 1;
    state.player.angle = 0.2; state.player.moving = false;
    state.miso.x = 788; state.miso.y = 1648; state.miso.facing = -1;
    state.miso.bubble = '! 喵'; state.miso.bubbleTimer = 999;
    state.miso.hearts = [
      { x: 768, y: 1578, vx: 0, life: 1 }, { x: 802, y: 1556, vx: 0, life: 0.9 },
      { x: 786, y: 1534, vx: 0, life: 0.8 },
    ];
    state.nearPlace = 'village'; state.zoom = 0.84;
    const cart = state.vehicles[0];
    cart.x = 1010; cart.y = 1608; cart.angle = 0.08;
    // Elder Maro west of the mosaic, Rosa at her stall, Sana visiting.
    const elder = villager('elder'); elder.x = 604; elder.y = 1548; elder.facing = 1;
    const rosa = villager('rosa'); rosa.x = 478; rosa.y = 1588; rosa.facing = 1;
    const sana = villager('sana'); sana.x = 598; sana.y = 1784; sana.facing = 1;
    const toby = villager('toby'); toby.x = 940; toby.y = 1472; toby.facing = -1;
    const miller = villager('miller'); miller.x = 1180; miller.y = 2180;
    state.dayPhase = 0.46; state.weather = 'petals';
    state.banner = { icon: '🐱', title: 'LANTERN VALE',
      sub: 'Miso at your heels · treasure to dig · a cart trial to beat', life: 999 };
    state.camX = 800; state.camY = 1480;
  }
  // Villagers hold their staged spots instead of wandering mid-screenshot.
  for (const v of state.villagers) {
    v.wander = 9999; v.tx = v.x; v.ty = v.y; v.moving = false;
  }
  state.routeTimer = 0;
}
