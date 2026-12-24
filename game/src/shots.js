// Screenshot scenes behind ?shot=cover|drive|map|night. Each one puts the real
// game into a moment a player genuinely reaches — mid-quest on the village road,
// driving the lake bridge at dusk, reading the valley map, and a lit shrine at
// night — so the screenshots show the game itself, HUD and all.
export function stageShot(name, state) {
  state.screen = 'play';
  state.coins = 140; state.shards = 7; state.hearts = 5;
  state.discovered = ['village', 'pinewood', 'lighthouse', 'windmill'];
  const villager = (id) => state.villagers.find((v) => v.id === id);
  if (name === 'drive') {
    state.chapter = 2; state.fireflies = 5;
    const cart = state.vehicles[0];
    cart.x = 1740; cart.y = 960; cart.angle = 0; cart.speed = 430;
    state.riding = cart;
    state.player.x = cart.x; state.player.y = cart.y;
    state.dayPhase = 0.465; state.zoom = 0.8; state.nearPlace = 'lighthouse'; state.weather = 'clear';
    state.banner = { icon: '🗼', title: 'Mirror Lake', sub: 'Crossing the bridge to the lighthouse', life: 3 };
  } else if (name === 'map') {
    state.chapter = 4; state.shrinesLit = ['sakura'];
    state.player.x = 2640; state.player.y = 1700;
    state.dayPhase = 0.3; state.weather = 'clear';
    state.mapOpen = true; state.nearPlace = 'sakura';
  } else if (name === 'night') {
    // Midnight at Firefly Harbour: the lit shrine, dock and cart under the moon,
    // gold route running north-east to the next shrine.
    state.chapter = 4; state.shrinesLit = ['harbour'];
    state.discovered = ['village', 'pinewood', 'lighthouse', 'windmill', 'harbour'];
    state.player.x = 1850; state.player.y = 2150; state.player.facing = 1;
    state.player.angle = -0.4;
    state.nearPlace = 'harbour'; state.zoom = 0.9;
    state.dayPhase = 0.75; state.weather = 'clear';
    state.banner = { icon: '⚓', title: 'Firefly Harbour', sub: 'One shrine lit — two to go', life: 3 };
    const cart = state.vehicles[1];
    cart.x = 1985; cart.y = 2305; cart.angle = -0.12;
    // Pip mends nets on the dock, clear of the shrine and banner.
    const pip = villager('pip'); pip.x = 1750; pip.y = 2320; pip.facing = 1;
    const miller = villager('miller'); miller.x = 1350; miller.y = 2180;
    state.wisps.forEach((w, i) => {
      // Stunned wisps hold their spots instead of hunting mid-screenshot.
      if (i < 3) { w.alive = true; w.stun = 9999; w.x = [2280, 2380, 2200][i]; w.y = [2020, 2180, 2320][i]; }
      else w.alive = false;
    });
  } else { // cover: golden hour on the village road, cart parked beside you
    state.chapter = 1; state.fireflies = 2;
    state.player.x = 900; state.player.y = 1660; state.player.facing = 1;
    state.nearPlace = 'village'; state.zoom = 1.08;
    state.player.angle = 0;
    const cart = state.vehicles[0];
    cart.x = 1090; cart.y = 1610; cart.angle = 0.1;
    // Elder Maro by the great lantern, where his name clears the quest tracker.
    const elder = villager('elder'); elder.x = 635; elder.y = 1600; elder.facing = 1;
    // Miller Bram is down in his fields, out of this frame.
    const miller = villager('miller'); miller.x = 1180; miller.y = 2180;
    state.dayPhase = 0.435; state.weather = 'petals';
    state.banner = { icon: '🏮', title: 'Lantern Village', sub: 'Chapter 2 · Fireflies for the Festival', life: 3 };
  }
  // Villagers hold their staged spots instead of wandering mid-screenshot.
  for (const v of state.villagers) {
    v.wander = 9999; v.tx = v.x; v.ty = v.y; v.moving = false;
  }
  state.camX = state.player.x; state.camY = state.player.y;
  state.routeTimer = 0;
}
