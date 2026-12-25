# lantern-vale-01

[![make.fun · best-open-world-game-20261224-0000](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/WaterRainCat/lantern-vale-01/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/WaterRainCat/lantern-vale-01/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000?utm_source=github&utm_medium=readme&utm_campaign=best-open-world-game-20261224-0000)

**Lantern Vale** — an open-world lantern valley in the browser. The festival
lanterns have gone dark, and you are the little cat-eared keeper who has to
relight them: gather fireflies in Pinewood Hollow, carry a parcel across the
Mirror Lake bridge to the lighthouse, find the windmill's lost gears, and
relight the three shrines — Sakura, Ember Ridge and Firefly Harbour — before
the festival can begin.

The whole valley is one connected world you cross your own way: on foot with a
sprint and a stamina bar, driving the lantern cart along the road network
(roads are faster than grass, so choosing a route matters), sailing the
firefly boat across Mirror Lake, or **riding the festival balloon** (G at its
dock east of the village plaza): steer with WASD high over rooftops and lake,
ride the valley breeze, and thread the **twelve golden sky rings** hung over
the landmarks — each pays coins, the next one glows with a pillar of light,
and landing anywhere dry turns the balloon into a shortcut home. A gold
dotted route along the real roads, a compass, a circular minimap cut from the
same terrain painting and a full valley map (M) keep eight landmarks —
village, pinewood, lighthouse, windmill fields, sakura shrine, ember ridge,
castle ruins and harbour — always in reach, and discovering each one pays.
New keepers get a "first steps" checklist (talk, fish, fly, open the map)
and a nearby-discoveries line under the quest tracker, so the valley's side
content is in view from the first minute.

**Fish, cook, and fill the keeper's journal.** Six fishing banks — Mirror Lake's
shores, the harbour dock, the river bend, Pinewood Pond and Sakura Pond — each
hold their own catch: cast with Q, watch the bobber, and reel the instant the
**!** flashes. Eight species fill the journal (B): sakura koi under the
blossoms, star trout in the pine pond, moon eels that only bite after dark,
and the legendary Golden Lanternfish that rises only at dusk, exactly when the
lantern strings come on. Cook a catch at any of the four campfires (C) to mend
hearts, refill stamina and quicken your paws, and earn the journal's eleven
vale honours — from First Cast and First Flight to Keeper of the Golden Fish
and Keeper of the Sky — along the way.

Villagers wander their home landmarks with things to say (Rosa sells festival
buns under the lantern strings; Pip will tell you where the eels hide), shadow
wisps drift out after dark and hunt your lantern (scatter them with a flare),
ducks paddle Mirror Lake, butterflies work the meadows, fireflies and paper
lanterns rise at dusk, and the sun rolls through dawn, day, dusk and a starry
night while petals or rain showers pass over. Twenty star shards hide where the
roads bend. Progress — quest, coins, fish, journal and all — saves in
localStorage, so Continue picks the journey up where you left it. Everything is
drawn and sounded procedurally on one canvas: no images, no libraries, no
network requests.

## How to play

| Input | Action |
| --- | --- |
| WASD / arrow keys | Walk the valley |
| Shift | Sprint (stamina) |
| E | Talk, light shrines, hand in quests, cook |
| Q | Fish at a 🎣 bank — cast, wait for the !, reel |
| C | Cook a caught fish at a 🔥 campfire |
| B | Keeper's journal — fish codex and vale honours |
| F | Get in / out of the lantern cart or firefly boat |
| G | Ride / land the 🎈 festival balloon — thread the ⭕ sky rings |
| W/S + A/D in a vehicle | Drive and steer (WASD steers the balloon) |
| Space | Lantern flare — scatters shadow wisps |
| M | Full valley map with landmarks, fishing banks, campfires, balloon and sky rings |
| P / Esc | Pause |
| H | Help |
| N | Mute |
| Mouse | Menus and dialogue |

## The quest

Six chapters: the Elder's request, fireflies for the festival, a parcel for
the lighthouse, the stopped windmill, relighting the three shrines, and the
lantern festival itself — with coins for every chapter, landmark, wisp, fish,
sky ring and honour, and free roam afterwards: the journal's last species is
still out there, waiting for dusk, and the last sky ring still hangs over the
ridge.

Serve it locally with `node serve.ts`, then open http://localhost:8080.
