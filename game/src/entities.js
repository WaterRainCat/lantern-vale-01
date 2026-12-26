// Everyone and everything that moves: villagers with things to say, the cart and
// the boat you can drive, and the shadow wisps that drift out after dark.
import { distance } from './random.js';

export const VILLAGERS = [
  { id: 'elder', name: 'Elder Maro', x: 628, y: 1462, home: [628, 1462], colour: '#9b5de5', hat: '🎩',
    lines: ['The valley lanterns have gone dark, little keeper.', 'Follow the gold route — it always knows the road.',
      'Eight 🌀 waystone lanterns sleep beside the landmarks. Light one (E), and it will carry you to any other you have lit.'] },
  { id: 'keeper', name: 'Keeper June', x: 2330, y: 900, home: [2330, 900], colour: '#e76f51', hat: '🧢',
    lines: ['From up here I can see every road in the valley.', 'The bridge is the fastest way across Mirror Lake.'] },
  { id: 'miller', name: 'Miller Bram', x: 1180, y: 2010, home: [1180, 2010], colour: '#2a9d8f', hat: '👒',
    lines: ['My windmill stopped turning at dawn.', 'Gears roll downhill — check the fields around us.'] },
  { id: 'pip', name: 'Pip the Fisher', x: 2060, y: 2190, home: [2060, 2190], colour: '#00bbf9', hat: '🎣',
    lines: ['Cast with Q at any dock or shore — reel the instant you see the !',
      'Cook a catch at a campfire (C). A warm meal mends hearts and quickens paws.',
      'The Golden Lanternfish only rises at dusk. Press B for your journal.',
      'E at the 🏆 derby board: 90 seconds, most points wins. Rain pays ×1.5!'] },
  { id: 'sana', name: 'Sana', x: 2640, y: 1580, home: [2640, 1580], colour: '#ef7aa0', hat: '🌸',
    lines: ['The sakura petals fall all year here.', 'Sakura koi drift in our pond, south-east of the shrine.'] },
  { id: 'oren', name: 'Oren the Scout', x: 2810, y: 520, home: [2810, 520], colour: '#e5989b', hat: '🧭',
    lines: ['Wisps nest in the castle ruins after dark.', 'Your lantern flare (Space) scatters them.'] },
  { id: 'mabel', name: 'Mabel', x: 610, y: 760, home: [610, 760], colour: '#7fc97f', hat: '🍄',
    lines: ['Fireflies love the deep pine shade.', 'Star trout hide in Pinewood Pond, west of here.'] },
  { id: 'toby', name: 'Toby', x: 1520, y: 1620, home: [1520, 1620], colour: '#f4d35e', hat: '🪁',
    lines: ['I raced the cart to the harbour once. Once.',
      'The festival balloon docks east of the village — G to ride it, then thread the gold sky rings!',
      'Press M any time to see the whole valley map.'] },
  { id: 'rosa', name: 'Rosa the Baker', x: 782, y: 1492, home: [782, 1492], colour: '#e63946', hat: '🧁',
    lines: ['Festival buns, still warm! The lantern strings go up at dusk.',
      'A cooked fish by the campfire beats any bun after a long road.',
      'The 📌 notice board east of the plaza always needs a keeper.',
      'Coins burning a hole in your satchel? The 🔨 Lantern Workshop bench is south-east of the plaza — boots, lanterns, even a golden hook.'] },
  { id: 'finn', name: 'Finn', x: 500, y: 968, home: [500, 968], colour: '#2a9d8f', hat: '🧢',
    lines: ['Shh — the pond trout spook easy. Cast, wait for the !, then Q again.',
      'Moon eels only bite after dark. Spooky. Tasty, though.'] },
];

export function makeVehicles() {
  return [
    { id: 'cart', kind: 'cart', name: 'Lantern Cart', x: 965, y: 1575, angle: 0.12, speed: 0, colour: '#e76f51' },
    { id: 'cart2', kind: 'cart', name: 'Harbour Cart', x: 1980, y: 2280, angle: 2.6, speed: 0, colour: '#2a9d8f' },
    { id: 'boat', kind: 'boat', name: 'Firefly Boat', x: 1760, y: 1180, angle: -Math.PI / 2, speed: 0, colour: '#f4d35e' },
  ];
}

export function makeWisps(count = 14) {
  const homes = [[3020, 900], [2810, 430], [610, 700], [2640, 1640], [1500, 300], [3100, 1900], [300, 1100]];
  const wisps = [];
  for (let i = 0; i < count; i += 1) {
    const home = homes[i % homes.length];
    wisps.push({ x: home[0] + (i * 67) % 240 - 120, y: home[1] + (i * 91) % 200 - 100,
      home, hp: 2, phase: i * 1.7, stun: 0, alive: true, respawn: 0 });
  }
  return wisps;
}

/** Villagers amble around home; wisps hunt the player when it is dark. */
export function stepEntities(state, dt, darkness) {
  for (const v of state.villagers) {
    v.wander = (v.wander || 0) - dt;
    if (v.wander <= 0) {
      v.wander = 2 + Math.random() * 3;
      v.tx = v.home[0] + (Math.random() - 0.5) * 90;
      v.ty = v.home[1] + (Math.random() - 0.5) * 70;
    }
    const d = distance(v.x, v.y, v.tx ?? v.x, v.ty ?? v.y);
    if (d > 6) {
      v.x += ((v.tx - v.x) / d) * 42 * dt;
      v.y += ((v.ty - v.y) / d) * 42 * dt;
      v.facing = v.tx >= v.x ? 1 : -1;
      v.moving = true;
    } else v.moving = false;
  }
  const p = state.player;
  for (const w of state.wisps) {
    if (!w.alive) {
      w.respawn -= dt;
      if (w.respawn <= 0 && darkness > 0.35) { w.alive = true; w.hp = 2; w.x = w.home[0]; w.y = w.home[1]; }
      continue;
    }
    w.phase += dt * 3;
    if (w.stun > 0) { w.stun -= dt; continue; }
    const d = distance(w.x, w.y, p.x, p.y);
    const hunting = darkness > 0.3 && d < 520;
    const tx = hunting ? p.x : w.home[0] + Math.cos(w.phase * 0.4) * 130;
    const ty = hunting ? p.y : w.home[1] + Math.sin(w.phase * 0.33) * 90;
    const td = distance(w.x, w.y, tx, ty) || 1;
    const speed = hunting ? 128 : 46;
    w.x += ((tx - w.x) / td) * speed * dt;
    w.y += ((ty - w.y) / td) * speed * dt;
    if (hunting && d < 44 && state.hurtCooldown <= 0 && !state.riding && !state.flying) {
      state.hearts -= 1;
      state.hurtCooldown = 1.2;
      state.flash = 0.35;
      state.events.push({ type: 'hurt' });
      const push = 90;
      p.x += ((p.x - w.x) / (d || 1)) * push;
      p.y += ((p.y - w.y) / (d || 1)) * push;
    }
  }
}
