// Drawing the valley: a pre-rendered terrain painting (grass, lake, roads and
// fields), then everything that stands on it, sorted so nearer things overlap
// farther ones, under a day-night sky with weather.
import { WORLD, COLOURS, FONT } from './config.js';
import { LAKE, BRIDGE, ROAD_NODES, ROAD_EDGES, LANDMARKS, pointOnRoad } from './world.js';
import { clamp, lerp } from './random.js';

let terrain = null;
let mapTerrain = null;

export function buildTerrain(scenery) {
  terrain = document.createElement('canvas');
  terrain.width = WORLD.width; terrain.height = WORLD.height;
  const g = terrain.getContext('2d');
  const grass = g.createLinearGradient(0, 0, WORLD.width, WORLD.height);
  grass.addColorStop(0, '#79b657'); grass.addColorStop(0.45, '#8fc45e');
  grass.addColorStop(0.75, '#a8c95f'); grass.addColorStop(1, '#7fb069');
  g.fillStyle = grass; g.fillRect(0, 0, WORLD.width, WORLD.height);
  // Region tints so each corner of the map reads as its own place.
  const blob = (x, y, r, colour) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, colour); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  blob(610, 700, 560, 'rgba(46,110,60,0.55)');        // Pinewood shade
  blob(2640, 1640, 520, 'rgba(244,167,195,0.5)');     // Sakura blush
  blob(2850, 380, 620, 'rgba(150,130,120,0.65)');     // Ember Ridge rock
  blob(1180, 2050, 560, 'rgba(233,196,106,0.5)');     // Windmill wheat
  blob(700, 1520, 480, 'rgba(255,230,160,0.35)');     // Village warmth
  blob(2060, 2250, 460, 'rgba(127,209,216,0.4)');     // Harbour shallows
  blob(1500, 300, 620, 'rgba(90,160,90,0.4)');
  // Mown patches and meadow texture.
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < 260; i += 1) {
    g.fillStyle = `rgba(${90 + rnd() * 60},${150 + rnd() * 50},70,0.16)`;
    g.beginPath();
    g.ellipse(rnd() * WORLD.width, rnd() * WORLD.height, 60 + rnd() * 190, 34 + rnd() * 90, rnd() * 3, 0, 7);
    g.fill();
  }
  // Wheat field stripes around the windmill.
  g.save();
  g.translate(1180, 2080); g.rotate(-0.18);
  for (let i = -6; i < 7; i += 1) {
    g.fillStyle = i % 2 ? 'rgba(240,205,110,0.75)' : 'rgba(214,178,84,0.75)';
    g.fillRect(i * 64, -230, 60, 460);
  }
  g.restore();
  // Mirror Lake with a sandy shore and sparkle.
  g.fillStyle = '#ecd9a0';
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx + 34, LAKE.ry + 30, 0, 0, 7); g.fill();
  const water = g.createRadialGradient(LAKE.x - 160, LAKE.y - 110, 60, LAKE.x, LAKE.y, LAKE.rx);
  water.addColorStop(0, '#8fd8e8'); water.addColorStop(0.6, '#4fb3d9'); water.addColorStop(1, '#2e86ab');
  g.fillStyle = water;
  g.beginPath(); g.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = 3;
  for (let i = 0; i < 46; i += 1) {
    const x = LAKE.x + (rnd() - 0.5) * LAKE.rx * 1.7, y = LAKE.y + (rnd() - 0.5) * LAKE.ry * 1.7;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26 + rnd() * 44, y); g.stroke();
  }
  // A river running south from the lake to Firefly Harbour.
  g.strokeStyle = '#5db9d9'; g.lineWidth = 74; g.lineCap = 'round';
  g.beginPath(); g.moveTo(1900, 1260);
  g.quadraticCurveTo(2050, 1650, 1980, 1960);
  g.quadraticCurveTo(1940, 2160, 2060, 2320); g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 8;
  g.beginPath(); g.moveTo(1920, 1300); g.quadraticCurveTo(2060, 1650, 2000, 1950); g.stroke();
  // Roads: pale packed earth with a darker edge and a dashed centre line.
  for (const pass of [[86, '#c9a86a'], [72, '#e3c98f']]) {
    g.strokeStyle = pass[1]; g.lineWidth = pass[0]; g.lineCap = 'round';
    for (const [na, nb] of ROAD_EDGES) {
      const a = ROAD_NODES[na], b = ROAD_NODES[nb];
      g.beginPath(); g.moveTo(a[0], a[1]);
      for (let i = 1; i <= 16; i += 1) { const p = pointOnRoad(a, b, i / 16); g.lineTo(p[0], p[1]); }
      g.stroke();
    }
  }
  g.strokeStyle = 'rgba(255,250,230,0.75)'; g.lineWidth = 5; g.setLineDash([26, 30]);
  for (const [na, nb] of ROAD_EDGES) {
    const a = ROAD_NODES[na], b = ROAD_NODES[nb];
    g.beginPath(); g.moveTo(a[0], a[1]);
    for (let i = 1; i <= 16; i += 1) { const p = pointOnRoad(a, b, i / 16); g.lineTo(p[0], p[1]); }
    g.stroke();
  }
  g.setLineDash([]);
  // The lake bridge: timber planks and rails over the water.
  g.fillStyle = '#a9744f';
  g.fillRect(BRIDGE.x1 - 40, BRIDGE.y - BRIDGE.half, BRIDGE.x2 - BRIDGE.x1 + 80, BRIDGE.half * 2);
  g.strokeStyle = 'rgba(90,58,36,0.55)'; g.lineWidth = 3;
  for (let x = BRIDGE.x1 - 40; x < BRIDGE.x2 + 40; x += 34) {
    g.beginPath(); g.moveTo(x, BRIDGE.y - BRIDGE.half); g.lineTo(x, BRIDGE.y + BRIDGE.half); g.stroke();
  }
  g.fillStyle = '#7c5233';
  g.fillRect(BRIDGE.x1 - 40, BRIDGE.y - BRIDGE.half - 10, BRIDGE.x2 - BRIDGE.x1 + 80, 12);
  g.fillRect(BRIDGE.x1 - 40, BRIDGE.y + BRIDGE.half - 2, BRIDGE.x2 - BRIDGE.x1 + 80, 12);
  // Village plaza and harbour dock.
  g.fillStyle = '#e8d3a2'; g.beginPath(); g.arc(700, 1520, 150, 0, 7); g.fill();
  g.strokeStyle = '#c9a86a'; g.lineWidth = 6; g.beginPath(); g.arc(700, 1520, 150, 0, 7); g.stroke();
  g.beginPath(); g.arc(700, 1520, 92, 0, 7); g.stroke();
  g.fillStyle = '#a9744f'; g.fillRect(1960, 2240, 260, 44);
  for (const flower of scenery.flowers) {
    g.fillStyle = flower.colour;
    g.beginPath(); g.arc(flower.x, flower.y, 4, 0, 7); g.fill();
  }
  buildMapTerrain(scenery);
  return terrain;
}

/**
 * The full-map painting: the terrain plus miniature scenery icons (pine and
 * sakura woods, Ember Ridge peaks, houses and the tall landmarks), so the map
 * reads as the valley's geography instead of a plain green sheet. The world
 * itself keeps the clean terrain; the real props stand on that.
 */
function buildMapTerrain(scenery) {
  mapTerrain = document.createElement('canvas');
  mapTerrain.width = WORLD.width; mapTerrain.height = WORLD.height;
  const g = mapTerrain.getContext('2d');
  g.drawImage(terrain, 0, 0);
  // Stronger region floors under the icons.
  const floor = (x, y, r, colour) => {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, colour); grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  floor(610, 700, 520, 'rgba(30,90,50,0.5)');
  floor(300, 300, 420, 'rgba(30,90,50,0.45)');
  floor(3100, 1900, 440, 'rgba(30,90,50,0.45)');
  floor(2640, 1640, 480, 'rgba(240,140,180,0.45)');
  floor(2850, 380, 640, 'rgba(120,105,100,0.55)');
  floor(1500, 300, 560, 'rgba(50,120,60,0.4)');
  const props = [...scenery.props].sort((a, b) => a.y - b.y);
  for (const p of props) {
    const s = p.scale || 1;
    if (p.kind === 'pine') {
      g.fillStyle = '#245c40';
      g.beginPath();
      g.moveTo(p.x - 42 * s, p.y + 30 * s); g.lineTo(p.x, p.y - 78 * s);
      g.lineTo(p.x + 42 * s, p.y + 30 * s); g.closePath(); g.fill();
      g.fillStyle = '#35795a';
      g.beginPath();
      g.moveTo(p.x - 28 * s, p.y - 6 * s); g.lineTo(p.x, p.y - 78 * s);
      g.lineTo(p.x + 28 * s, p.y - 6 * s); g.closePath(); g.fill();
    } else if (p.kind === 'oak' || p.kind === 'sakura') {
      g.fillStyle = p.kind === 'sakura' ? '#f2a0c0' : '#4e9a51';
      for (const [dx, dy, r] of [[0, -18, 40], [-30, 8, 30], [30, 8, 30]]) {
        g.beginPath(); g.arc(p.x + dx * s, p.y + dy * s, r * s, 0, 7); g.fill();
      }
      g.fillStyle = p.kind === 'sakura' ? 'rgba(255,220,235,0.8)' : 'rgba(160,220,150,0.7)';
      g.beginPath(); g.arc(p.x - 14 * s, p.y - 30 * s, 16 * s, 0, 7); g.fill();
    } else if (p.kind === 'peak') {
      g.fillStyle = '#8d93a8';
      g.beginPath();
      g.moveTo(p.x - 130 * s, p.y + 44 * s); g.lineTo(p.x, p.y - 190 * s);
      g.lineTo(p.x + 130 * s, p.y + 44 * s); g.closePath(); g.fill();
      g.fillStyle = '#6e7590';
      g.beginPath();
      g.moveTo(p.x, p.y - 190 * s); g.lineTo(p.x + 130 * s, p.y + 44 * s);
      g.lineTo(p.x + 10 * s, p.y + 44 * s); g.closePath(); g.fill();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(p.x - 38 * s, p.y - 128 * s); g.lineTo(p.x, p.y - 190 * s);
      g.lineTo(p.x + 40 * s, p.y - 126 * s); g.lineTo(p.x + 12 * s, p.y - 140 * s);
      g.lineTo(p.x - 14 * s, p.y - 122 * s); g.closePath(); g.fill();
    } else if (p.kind === 'house') {
      g.fillStyle = '#fdf3dd'; g.fillRect(p.x - 40 * s, p.y - 26 * s, 80 * s, 58 * s);
      g.fillStyle = p.colour;
      g.beginPath();
      g.moveTo(p.x - 50 * s, p.y - 22 * s); g.lineTo(p.x, p.y - 72 * s);
      g.lineTo(p.x + 50 * s, p.y - 22 * s); g.closePath(); g.fill();
    } else if (p.kind === 'lamp') {
      g.fillStyle = 'rgba(255,190,80,0.9)';
      g.beginPath(); g.arc(p.x, p.y - 20, 11, 0, 7); g.fill();
    } else if (p.kind === 'lighthouse') {
      for (let i = 0; i < 4; i += 1) {
        g.fillStyle = i % 2 ? '#e63946' : '#fdf3dd';
        g.fillRect(p.x - 30 + i * 4, p.y - i * 52, 60 - i * 8, 54);
      }
      g.fillStyle = '#ffd166'; g.beginPath(); g.arc(p.x, p.y - 178, 24, 0, 7); g.fill();
    } else if (p.kind === 'windmill') {
      g.fillStyle = '#fdf3dd';
      g.beginPath();
      g.moveTo(p.x - 44, p.y + 34); g.lineTo(p.x - 26, p.y - 130);
      g.lineTo(p.x + 26, p.y - 130); g.lineTo(p.x + 44, p.y + 34); g.closePath(); g.fill();
      g.strokeStyle = '#fff6e3'; g.lineWidth = 17; g.lineCap = 'round';
      for (const a of [0.6, 0.6 + Math.PI / 2, 0.6 + Math.PI, 0.6 + 3 * Math.PI / 2]) {
        g.beginPath(); g.moveTo(p.x, p.y - 138);
        g.lineTo(p.x + Math.cos(a) * 118, p.y - 138 + Math.sin(a) * 118); g.stroke();
      }
      g.fillStyle = '#7c5233'; g.beginPath(); g.arc(p.x, p.y - 138, 15, 0, 7); g.fill();
    } else if (p.kind === 'castle') {
      g.fillStyle = '#a8adc0'; g.fillRect(p.x - 105, p.y - 90, 210, 140);
      for (const dx of [-128, 76]) {
        g.fillStyle = '#b8bdd0'; g.fillRect(p.x + dx, p.y - 170, 54, 220);
        g.fillStyle = '#5a6b8c';
        g.beginPath();
        g.moveTo(p.x + dx - 8, p.y - 166); g.lineTo(p.x + dx + 27, p.y - 232);
        g.lineTo(p.x + dx + 62, p.y - 166); g.closePath(); g.fill();
      }
      g.fillStyle = '#33415c'; g.fillRect(p.x - 30, p.y - 6, 60, 56);
    } else if (p.kind === 'shrine') {
      g.fillStyle = '#c0392b';
      g.fillRect(p.x - 58, p.y - 96, 116, 18);
      g.fillRect(p.x - 44, p.y - 96, 15, 118); g.fillRect(p.x + 29, p.y - 96, 15, 118);
      g.fillStyle = '#ffd166'; g.beginPath(); g.arc(p.x, p.y - 40, 17, 0, 7); g.fill();
    } else if (p.kind === 'greatLantern') {
      g.fillStyle = '#e63946'; g.fillRect(p.x - 56, p.y - 104, 112, 15);
      for (const dx of [-40, 0, 40]) {
        g.fillStyle = '#ffb347';
        g.beginPath(); g.ellipse(p.x + dx, p.y - 62, 19, 24, 0, 0, 7); g.fill();
      }
    }
  }
}

export function terrainCanvas() { return terrain; }
export function mapCanvas() { return mapTerrain || terrain; }

/** 0 at noon, 1 at midnight; also the sun's colour for the sky wash. */
export function darknessAt(dayPhase) {
  // dayPhase 0 = dawn, 0.25 = noon, 0.5 = dusk, 0.75 = midnight.
  const sun = Math.sin(dayPhase * Math.PI * 2);
  return clamp(0.58 - sun * 0.8, 0, 0.9);
}

function shadow(g, x, y, rx, ry) {
  g.fillStyle = 'rgba(30,50,35,0.28)';
  g.beginPath(); g.ellipse(x + rx * 0.35, y, rx, ry, 0, 0, 7); g.fill();
}

function drawTree(g, p, time) {
  const s = p.scale, sway = Math.sin(time * 1.3 + p.x * 0.01) * 2;
  shadow(g, p.x, p.y, 34 * s, 12 * s);
  g.fillStyle = '#7c5233';
  g.fillRect(p.x - 5 * s, p.y - 34 * s, 10 * s, 36 * s);
  if (p.kind === 'pine') {
    const greens = ['#2d6a4f', '#35795a', '#40916c'];
    for (let i = 0; i < 3; i += 1) {
      g.fillStyle = greens[i];
      const w = (52 - i * 13) * s, top = p.y - (118 - i * 30) * s;
      g.beginPath();
      g.moveTo(p.x - w / 2 + sway * i * 0.4, top + 52 * s);
      g.lineTo(p.x + sway * i * 0.4, top);
      g.lineTo(p.x + w / 2 + sway * i * 0.4, top + 52 * s);
      g.closePath(); g.fill();
    }
  } else {
    const palette = p.kind === 'sakura'
      ? ['#f7b2cc', '#f48fb1', '#fbc2d6'] : ['#4e9a51', '#66bb6a', '#81c784'];
    const blobs = [[0, -78, 40], [-30, -58, 30], [30, -58, 30], [0, -104, 30]];
    blobs.forEach(([dx, dy, r], i) => {
      g.fillStyle = palette[i % 3];
      g.beginPath(); g.arc(p.x + dx * s + sway, p.y + dy * s, r * s, 0, 7); g.fill();
    });
    g.fillStyle = 'rgba(255,255,255,0.22)';
    g.beginPath(); g.arc(p.x - 14 * s + sway, p.y - 92 * s, 16 * s, 0, 7); g.fill();
  }
}

function drawHouse(g, p, darkness) {
  const s = p.scale;
  shadow(g, p.x, p.y + 26 * s, 58 * s, 18 * s);
  g.fillStyle = '#fdf3dd';
  g.fillRect(p.x - 46 * s, p.y - 46 * s, 92 * s, 74 * s);
  g.fillStyle = p.colour;
  g.beginPath();
  g.moveTo(p.x - 58 * s, p.y - 42 * s); g.lineTo(p.x, p.y - 96 * s);
  g.lineTo(p.x + 58 * s, p.y - 42 * s); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.16)';
  g.beginPath();
  g.moveTo(p.x, p.y - 96 * s); g.lineTo(p.x + 58 * s, p.y - 42 * s);
  g.lineTo(p.x, p.y - 42 * s); g.closePath(); g.fill();
  g.fillStyle = '#7c5233'; g.fillRect(p.x - 13 * s, p.y - 12 * s, 26 * s, 40 * s);
  const lit = darkness > 0.25;
  g.fillStyle = lit ? '#ffd166' : '#bfe3ea';
  g.fillRect(p.x - 36 * s, p.y - 30 * s, 20 * s, 20 * s);
  g.fillRect(p.x + 16 * s, p.y - 30 * s, 20 * s, 20 * s);
  g.strokeStyle = '#7c5233'; g.lineWidth = 2.5;
  g.strokeRect(p.x - 36 * s, p.y - 30 * s, 20 * s, 20 * s);
  g.strokeRect(p.x + 16 * s, p.y - 30 * s, 20 * s, 20 * s);
}

function drawStructure(g, p, state, time, darkness) {
  const { x, y } = p;
  if (p.kind === 'lighthouse') {
    shadow(g, x, y + 30, 52, 16);
    for (let i = 0; i < 5; i += 1) {
      g.fillStyle = i % 2 ? '#e63946' : '#fdf3dd';
      const w = 62 - i * 7;
      g.fillRect(x - w / 2, y - 40 - i * 44, w, 46);
    }
    g.fillStyle = '#22303f'; g.fillRect(x - 24, y - 292, 48, 34);
    const glow = 0.55 + darkness;
    const grad = g.createRadialGradient(x, y - 275, 4, x, y - 275, 90);
    grad.addColorStop(0, `rgba(255,220,120,${0.75 * glow})`); grad.addColorStop(1, 'rgba(255,220,120,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y - 275, 90, 0, 7); g.fill();
    g.fillStyle = '#ffd166'; g.beginPath(); g.arc(x, y - 275, 15, 0, 7); g.fill();
    g.fillStyle = '#e63946';
    g.beginPath(); g.moveTo(x - 30, y - 292); g.lineTo(x, y - 332); g.lineTo(x + 30, y - 292); g.closePath(); g.fill();
    if (darkness > 0.2) { // rotating beam after dark
      const a = time * 0.5;
      g.fillStyle = `rgba(255,230,150,${0.16 * darkness})`;
      g.beginPath(); g.moveTo(x, y - 275);
      g.lineTo(x + Math.cos(a) * 620, y - 275 + Math.sin(a) * 620 - 70);
      g.lineTo(x + Math.cos(a) * 620, y - 275 + Math.sin(a) * 620 + 70);
      g.closePath(); g.fill();
    }
  } else if (p.kind === 'windmill') {
    shadow(g, x, y + 26, 54, 16);
    g.fillStyle = '#fdf3dd';
    g.beginPath(); g.moveTo(x - 42, y + 26); g.lineTo(x - 26, y - 150);
    g.lineTo(x + 26, y - 150); g.lineTo(x + 42, y + 26); g.closePath(); g.fill();
    g.fillStyle = '#e76f51';
    g.beginPath(); g.moveTo(x - 36, y - 146); g.lineTo(x, y - 196); g.lineTo(x + 36, y - 146); g.closePath(); g.fill();
    g.fillStyle = '#7c5233'; g.fillRect(x - 12, y - 16, 24, 42);
    g.fillStyle = darkness > 0.25 ? '#ffd166' : '#bfe3ea'; g.fillRect(x - 10, y - 104, 20, 20);
    const spin = state.chapter > 3 || state.gears >= 3 ? time * 0.9 : 0.6;
    g.save(); g.translate(x, y - 158); g.rotate(spin);
    for (let i = 0; i < 4; i += 1) {
      g.rotate(Math.PI / 2);
      g.fillStyle = '#fff6e3'; g.strokeStyle = '#c9a86a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(16, -118); g.lineTo(44, -118); g.lineTo(10, 0);
      g.closePath(); g.fill(); g.stroke();
    }
    g.restore();
    g.fillStyle = '#7c5233'; g.beginPath(); g.arc(x, y - 158, 10, 0, 7); g.fill();
  } else if (p.kind === 'castle') {
    shadow(g, x, y + 44, 120, 26);
    g.fillStyle = '#a8adc0'; g.fillRect(x - 96, y - 110, 192, 154);
    g.fillStyle = '#8d93a8';
    for (const dx of [-96, -48, 0, 48]) g.fillRect(x + dx, y - 138, 30, 30);
    for (const dx of [-118, 82]) {
      g.fillStyle = '#b8bdd0'; g.fillRect(x + dx, y - 196, 56, 240);
      g.fillStyle = '#5a6b8c';
      g.beginPath(); g.moveTo(x + dx - 8, y - 192); g.lineTo(x + dx + 28, y - 256);
      g.lineTo(x + dx + 64, y - 192); g.closePath(); g.fill();
      g.fillStyle = darkness > 0.25 ? '#ffd166' : '#33415c';
      g.fillRect(x + dx + 18, y - 160, 20, 30);
    }
    g.fillStyle = '#33415c';
    g.beginPath(); g.arc(x, y + 44, 34, Math.PI, 0); g.fill();
    g.fillRect(x - 34, y + 10, 68, 34);
    g.strokeStyle = '#e63946'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(x + 110, y - 252); g.lineTo(x + 110, y - 196); g.stroke();
    g.fillStyle = '#e63946';
    g.beginPath(); g.moveTo(x + 110, y - 252); g.lineTo(x + 146, y - 240); g.lineTo(x + 110, y - 228);
    g.closePath(); g.fill();
  } else if (p.kind === 'greatLantern') {
    shadow(g, x, y + 16, 40, 12);
    g.fillStyle = '#7c5233'; g.fillRect(x - 7, y - 96, 14, 108);
    g.fillStyle = '#e63946'; g.fillRect(x - 52, y - 118, 104, 12);
    for (const dx of [-38, 0, 38]) {
      const bob = Math.sin(time * 2 + dx) * 3;
      const grad = g.createRadialGradient(x + dx, y - 76 + bob, 3, x + dx, y - 76 + bob, 52);
      grad.addColorStop(0, `rgba(255,190,90,${0.35 + darkness * 0.6})`);
      grad.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(x + dx, y - 76 + bob, 52, 0, 7); g.fill();
      g.fillStyle = '#ffb347';
      g.beginPath(); g.ellipse(x + dx, y - 76 + bob, 17, 21, 0, 0, 7); g.fill();
      g.strokeStyle = '#e76f51'; g.lineWidth = 2;
      g.beginPath(); g.ellipse(x + dx, y - 76 + bob, 9, 21, 0, 0, 7); g.stroke();
    }
  } else if (p.kind === 'shrine') {
    const lit = state.shrinesLit.some((id) =>
      Math.abs(p.x - ({ sakura: 2640, ridge: 2810, harbour: 2060 })[id]) < 4);
    shadow(g, x, y + 14, 46, 13);
    g.fillStyle = '#c0392b';
    g.fillRect(x - 44, y - 104, 13, 118); g.fillRect(x + 31, y - 104, 13, 118);
    g.fillRect(x - 62, y - 126, 124, 15); g.fillRect(x - 50, y - 88, 100, 11);
    const grad = g.createRadialGradient(x, y - 52, 3, x, y - 52, lit ? 110 : 40);
    grad.addColorStop(0, lit ? 'rgba(255,205,92,0.85)' : 'rgba(255,205,92,0.18)');
    grad.addColorStop(1, 'rgba(255,205,92,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y - 52, lit ? 110 : 40, 0, 7); g.fill();
    g.fillStyle = lit ? '#ffd166' : '#8d93a8';
    g.beginPath(); g.ellipse(x, y - 52, 18, 23, 0, 0, 7); g.fill();
    g.strokeStyle = '#c0392b'; g.lineWidth = 2.5;
    g.beginPath(); g.ellipse(x, y - 52, 10, 23, 0, 0, 7); g.stroke();
  } else if (p.kind === 'peak') {
    const s = p.scale;
    shadow(g, p.x, p.y + 30 * s, 110 * s, 24 * s);
    g.fillStyle = '#8d93a8';
    g.beginPath(); g.moveTo(p.x - 120 * s, p.y + 34 * s); g.lineTo(p.x, p.y - 190 * s);
    g.lineTo(p.x + 120 * s, p.y + 34 * s); g.closePath(); g.fill();
    g.fillStyle = '#6e7590';
    g.beginPath(); g.moveTo(p.x, p.y - 190 * s); g.lineTo(p.x + 120 * s, p.y + 34 * s);
    g.lineTo(p.x + 8 * s, p.y + 34 * s); g.closePath(); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath(); g.moveTo(p.x - 36 * s, p.y - 132 * s); g.lineTo(p.x, p.y - 190 * s);
    g.lineTo(p.x + 38 * s, p.y - 130 * s); g.lineTo(p.x + 14 * s, p.y - 142 * s);
    g.lineTo(p.x - 8 * s, p.y - 126 * s); g.lineTo(p.x - 20 * s, p.y - 144 * s);
    g.closePath(); g.fill();
  } else if (p.kind === 'lamp') {
    g.fillStyle = '#4a3a2a'; g.fillRect(p.x - 3, p.y - 58, 6, 60);
    const glow = 0.25 + darkness * 0.75;
    const grad = g.createRadialGradient(p.x, p.y - 66, 2, p.x, p.y - 66, 44);
    grad.addColorStop(0, `rgba(255,200,100,${0.65 * glow})`); grad.addColorStop(1, 'rgba(255,200,100,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(p.x, p.y - 66, 44, 0, 7); g.fill();
    g.fillStyle = '#ffcf5c';
    g.beginPath(); g.ellipse(p.x, p.y - 66, 9, 12, 0, 0, 7); g.fill();
  } else if (p.kind === 'rock') {
    shadow(g, p.x, p.y + 6, 24 * p.scale, 8 * p.scale);
    g.fillStyle = '#9aa0b4';
    g.beginPath();
    g.moveTo(p.x - 24 * p.scale, p.y + 8 * p.scale);
    g.lineTo(p.x - 10 * p.scale, p.y - 20 * p.scale);
    g.lineTo(p.x + 14 * p.scale, p.y - 26 * p.scale);
    g.lineTo(p.x + 26 * p.scale, p.y + 8 * p.scale);
    g.closePath(); g.fill();
  }
}

export function drawCharacter(g, x, y, opts) {
  const { colour, facing = 1, moving = false, time = 0, isPlayer = false, name = '', hat = '' } = opts;
  const bob = moving ? Math.abs(Math.sin(time * 11)) * 5 : Math.sin(time * 2.2) * 1.6;
  shadow(g, x, y + 4, 20, 7);
  const legSwing = moving ? Math.sin(time * 11) * 9 : 0;
  g.strokeStyle = '#33415c'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - 6, y - 18 - bob); g.lineTo(x - 6 + legSwing, y - 1); g.stroke();
  g.beginPath(); g.moveTo(x + 6, y - 18 - bob); g.lineTo(x + 6 - legSwing, y - 1); g.stroke();
  g.fillStyle = colour;
  g.beginPath(); g.ellipse(x, y - 34 - bob, 16, 19, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.ellipse(x, y - 28 - bob, 8, 10, 0, 0, 7); g.fill();
  // Head with cat ears for the keeper; villagers get their hats.
  g.fillStyle = isPlayer ? '#f6c177' : '#f2c094';
  g.beginPath(); g.arc(x, y - 62 - bob, 14, 0, 7); g.fill();
  if (isPlayer) {
    g.fillStyle = '#f6c177';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + s * 12, y - 70 - bob); g.lineTo(x + s * 15, y - 88 - bob);
      g.lineTo(x + s * 3, y - 76 - bob); g.closePath(); g.fill();
    }
    g.fillStyle = '#ef7aa0';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + s * 10, y - 72 - bob); g.lineTo(x + s * 12, y - 82 - bob);
      g.lineTo(x + s * 5, y - 75 - bob); g.closePath(); g.fill();
    }
  }
  g.fillStyle = '#22303f';
  g.beginPath(); g.arc(x + facing * 5 - 4, y - 63 - bob, 2.1, 0, 7); g.fill();
  g.beginPath(); g.arc(x + facing * 5 + 5, y - 63 - bob, 2.1, 0, 7); g.fill();
  g.strokeStyle = '#22303f'; g.lineWidth = 1.8;
  g.beginPath(); g.arc(x + facing * 5, y - 56 - bob, 4, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  g.fillStyle = 'rgba(244,143,177,0.65)';
  g.beginPath(); g.arc(x - 9, y - 57 - bob, 3.4, 0, 7); g.fill();
  g.beginPath(); g.arc(x + 10, y - 57 - bob, 3.4, 0, 7); g.fill();
  if (hat) { g.font = '17px serif'; g.textAlign = 'center'; g.fillText(hat, x, y - 74 - bob); }
  if (isPlayer) { // the keeper's lantern, always lit
    const lx = x + facing * 24, ly = y - 30 - bob + Math.sin(time * 3) * 2;
    const grad = g.createRadialGradient(lx, ly, 2, lx, ly, 56);
    grad.addColorStop(0, 'rgba(255,205,92,0.8)'); grad.addColorStop(1, 'rgba(255,205,92,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(lx, ly, 56, 0, 7); g.fill();
    g.strokeStyle = '#7c5233'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(x + facing * 13, y - 42 - bob); g.lineTo(lx, ly - 12); g.stroke();
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(lx, ly, 10, 13, 0, 0, 7); g.fill();
    g.strokeStyle = '#e76f51'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(lx, ly, 5, 13, 0, 0, 7); g.stroke();
  }
  if (name) {
    g.font = `bold 14px ${FONT}`; g.textAlign = 'center';
    g.fillStyle = 'rgba(24,34,48,0.72)';
    const w = g.measureText(name).width + 16;
    g.beginPath(); g.roundRect(x - w / 2, y - 108 - bob, w, 22, 11); g.fill();
    g.fillStyle = '#fff6e3'; g.fillText(name, x, y - 93 - bob);
  }
}

export function drawVehicle(g, v, time) {
  g.save(); g.translate(v.x, v.y); g.rotate(v.angle);
  shadow(g, 0, 8, 46, 15);
  if (v.kind === 'cart') {
    g.fillStyle = '#7c5233';
    for (const [wx, wy] of [[-26, -24], [26, -24], [-26, 24], [26, 24]]) {
      g.beginPath(); g.arc(wx, wy, 11, 0, 7); g.fill();
      g.fillStyle = '#c9a86a'; g.beginPath(); g.arc(wx, wy, 4.5, 0, 7); g.fill();
      g.fillStyle = '#7c5233';
    }
    g.fillStyle = v.colour;
    g.beginPath(); g.roundRect(-40, -26, 80, 52, 14); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.beginPath(); g.roundRect(-40, -26, 80, 20, 10); g.fill();
    g.fillStyle = '#33415c';
    g.beginPath(); g.roundRect(-16, -18, 34, 36, 8); g.fill();
    g.fillStyle = '#bfe3ea';
    g.beginPath(); g.roundRect(20, -16, 14, 32, 5); g.fill();
    g.fillStyle = '#ffd166';
    g.beginPath(); g.arc(42, -16, 5, 0, 7); g.fill();
    g.beginPath(); g.arc(42, 16, 5, 0, 7); g.fill();
    // Lanterns strung over the cart bed.
    for (let i = 0; i < 4; i += 1) {
      g.fillStyle = ['#ffb347', '#ef7aa0', '#2ec4b6', '#ffd166'][i];
      g.beginPath(); g.ellipse(-34 + i * 9, -30 + Math.sin(time * 4 + i) * 2, 6, 8, 0, 0, 7); g.fill();
    }
  } else {
    g.fillStyle = '#a9744f';
    g.beginPath();
    g.moveTo(-46, -20); g.lineTo(30, -20); g.lineTo(52, 0); g.lineTo(30, 20); g.lineTo(-46, 20);
    g.closePath(); g.fill();
    g.fillStyle = v.colour;
    g.beginPath();
    g.moveTo(-40, -14); g.lineTo(26, -14); g.lineTo(42, 0); g.lineTo(26, 14); g.lineTo(-40, 14);
    g.closePath(); g.fill();
    g.strokeStyle = '#7c5233'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(-4, 0); g.lineTo(-4, -52); g.stroke();
    g.fillStyle = '#fff6e3';
    g.beginPath(); g.moveTo(-4, -52); g.lineTo(30, -8); g.lineTo(-4, -8); g.closePath(); g.fill();
    g.fillStyle = '#ef7aa0';
    g.beginPath(); g.moveTo(-4, -52); g.lineTo(-30, -12); g.lineTo(-4, -12); g.closePath(); g.fill();
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(44, 0, 7, 9, 0, 0, 7); g.fill();
  }
  g.restore();
}

function drawWisp(g, w, time) {
  const bob = Math.sin(w.phase) * 7;
  const grad = g.createRadialGradient(w.x, w.y - 30 + bob, 3, w.x, w.y - 30 + bob, 44);
  grad.addColorStop(0, 'rgba(120,90,220,0.75)'); grad.addColorStop(1, 'rgba(120,90,220,0)');
  g.fillStyle = grad; g.beginPath(); g.arc(w.x, w.y - 30 + bob, 44, 0, 7); g.fill();
  g.fillStyle = '#4a3a7a';
  g.beginPath(); g.ellipse(w.x, w.y - 30 + bob, 17, 21, 0, 0, 7); g.fill();
  g.beginPath();
  g.moveTo(w.x - 15, w.y - 14 + bob); g.lineTo(w.x - 6, w.y + 4 + bob);
  g.lineTo(w.x, w.y - 12 + bob); g.lineTo(w.x + 7, w.y + 4 + bob);
  g.lineTo(w.x + 15, w.y - 14 + bob); g.closePath(); g.fill();
  g.fillStyle = '#ffe66d';
  g.beginPath(); g.arc(w.x - 6, w.y - 34 + bob, 3.2, 0, 7); g.fill();
  g.beginPath(); g.arc(w.x + 6, w.y - 34 + bob, 3.2, 0, 7); g.fill();
}

export function drawRoute(g, route, time) {
  if (!route || route.length < 2) return;
  g.save();
  g.lineCap = 'round';
  g.setLineDash([0.1, 34]); g.lineDashOffset = -time * 56;
  const path = () => {
    g.beginPath(); g.moveTo(route[0][0], route[0][1]);
    for (const p of route.slice(1)) g.lineTo(p[0], p[1]);
  };
  // A dark halo under each gold dot, so the route reads on the pale road.
  g.strokeStyle = 'rgba(96,58,8,0.55)'; g.lineWidth = 16;
  path(); g.stroke();
  g.strokeStyle = 'rgba(255,207,92,0.98)'; g.lineWidth = 13;
  g.shadowColor = 'rgba(255,170,40,0.95)'; g.shadowBlur = 10;
  path(); g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255,248,220,0.55)'; g.lineWidth = 3.5;
  path(); g.stroke();
  g.restore();
  const [tx, ty] = route[route.length - 1];
  const pulse = 1 + Math.sin(time * 4) * 0.14;
  g.fillStyle = 'rgba(255,207,92,0.3)';
  g.beginPath(); g.ellipse(tx, ty, 44 * pulse, 17 * pulse, 0, 0, 7); g.fill();
  g.font = '34px serif'; g.textAlign = 'center';
  g.fillText('⭐', tx, ty - 52 - Math.sin(time * 3) * 7);
}

/** The whole world view for one frame. */
export function drawWorld(g, view, state, scenery, time) {
  const { camX, camY, zoom, width, height } = view;
  const darkness = darknessAt(state.dayPhase);
  g.save();
  g.translate(width / 2, height / 2);
  g.scale(zoom, zoom);
  g.translate(-camX, -camY);
  const left = camX - width / zoom / 2 - 160, right = camX + width / zoom / 2 + 160;
  const top = camY - height / zoom / 2 - 220, bottom = camY + height / zoom / 2 + 120;
  g.drawImage(terrain, 0, 0);
  drawRoute(g, state.route, time);
  // Pickups bobbing over the ground.
  for (const item of state.pickups) {
    if (item.taken || item.x < left || item.x > right || item.y < top || item.y > bottom) continue;
    const bob = Math.sin(time * 3 + item.x) * 6;
    if (item.kind === 'shard') {
      const grad = g.createRadialGradient(item.x, item.y - 26 + bob, 2, item.x, item.y - 26 + bob, 34);
      grad.addColorStop(0, 'rgba(160,230,255,0.85)'); grad.addColorStop(1, 'rgba(160,230,255,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(item.x, item.y - 26 + bob, 34, 0, 7); g.fill();
      g.font = '26px serif'; g.textAlign = 'center';
      g.fillText('💎', item.x, item.y - 16 + bob);
    } else if (item.kind === 'firefly') {
      const grad = g.createRadialGradient(item.x, item.y - 24 + bob, 2, item.x, item.y - 24 + bob, 30);
      grad.addColorStop(0, 'rgba(255,240,150,0.95)'); grad.addColorStop(1, 'rgba(255,240,150,0)');
      g.fillStyle = grad; g.beginPath(); g.arc(item.x, item.y - 24 + bob, 30, 0, 7); g.fill();
      g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(item.x, item.y - 24 + bob, 5, 0, 7); g.fill();
    } else {
      g.font = '28px serif'; g.textAlign = 'center';
      g.fillText('⚙️', item.x, item.y - 14 + bob);
    }
  }
  // Everything standing, far to near.
  const drawables = [];
  for (const p of scenery.props) {
    if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue;
    drawables.push({ y: p.y, draw: () => {
      if (p.kind === 'pine' || p.kind === 'oak' || p.kind === 'sakura') drawTree(g, p, time);
      else if (p.kind === 'house') drawHouse(g, p, darkness);
      else drawStructure(g, p, state, time, darkness);
    } });
  }
  for (const v of state.vehicles) {
    if (state.riding === v) continue;
    drawables.push({ y: v.y, draw: () => drawVehicle(g, v, time) });
  }
  for (const v of state.villagers) {
    drawables.push({ y: v.y, draw: () => drawCharacter(g, v.x, v.y, {
      colour: v.colour, facing: v.facing || 1, moving: v.moving, time, name: v.name, hat: v.hat }) });
  }
  for (const w of state.wisps) {
    if (w.alive) drawables.push({ y: w.y, draw: () => drawWisp(g, w, time) });
  }
  const p = state.player;
  if (state.riding) {
    drawables.push({ y: p.y, draw: () => {
      drawVehicle(g, state.riding, time);
      drawCharacter(g, p.x - Math.cos(state.riding.angle) * 6, p.y - 16, {
        colour: '#2ec4b6', facing: Math.cos(state.riding.angle) >= 0 ? 1 : -1,
        moving: false, time, isPlayer: true });
    } });
  } else {
    drawables.push({ y: p.y, draw: () => drawCharacter(g, p.x, p.y, {
      colour: '#2ec4b6', facing: p.facing, moving: p.moving, time, isPlayer: true }) });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  // Lantern flare ring.
  if (state.flareTimer > 0) {
    const r = Math.max(0, (0.45 - state.flareTimer) / 0.45 * 175);
    g.strokeStyle = `rgba(255,220,120,${state.flareTimer / 0.45})`;
    g.lineWidth = 9;
    g.beginPath(); g.ellipse(p.x, p.y - 26, r, r * 0.55, 0, 0, 7); g.stroke();
  }
  // Floating reward text.
  g.font = `bold 21px ${FONT}`; g.textAlign = 'center';
  for (const f of state.floaters) {
    g.fillStyle = `rgba(255,246,227,${clamp(f.life, 0, 1)})`;
    g.strokeStyle = `rgba(34,48,63,${clamp(f.life, 0, 1)})`; g.lineWidth = 4;
    g.strokeText(f.text, f.x, f.y); g.fillText(f.text, f.x, f.y);
  }
  g.restore();
  drawSkyWash(g, view, state, time, darkness);
  drawNightGlows(g, view, state, scenery, time, darkness);
}

/**
 * Lantern light redrawn over the night wash — the glows drawn with the props
 * sit under that wash and get dimmed by it, so after dark the lamps, shrines,
 * great lantern, lighthouse and the keeper's own lantern shine again here.
 */
function drawNightGlows(g, view, state, scenery, time, darkness) {
  if (darkness < 0.22) return;
  const { camX, camY, zoom, width, height } = view;
  const left = camX - width / zoom / 2 - 220, right = camX + width / zoom / 2 + 220;
  const top = camY - height / zoom / 2 - 260, bottom = camY + height / zoom / 2 + 160;
  g.save();
  g.translate(width / 2, height / 2);
  g.scale(zoom, zoom);
  g.translate(-camX, -camY);
  g.globalCompositeOperation = 'lighter';
  const glow = (x, y, r, alpha) => {
    const grad = g.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, `rgba(255,196,92,${alpha})`);
    grad.addColorStop(0.45, `rgba(255,170,70,${alpha * 0.45})`);
    grad.addColorStop(1, 'rgba(255,170,70,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  };
  const strength = clamp((darkness - 0.22) / 0.68, 0, 1);
  for (const p of scenery.props) {
    if (p.x < left || p.x > right || p.y < top || p.y > bottom) continue;
    if (p.kind === 'lamp') glow(p.x, p.y - 66, 96, 0.36 * strength);
    else if (p.kind === 'greatLantern') glow(p.x, p.y - 76, 200, 0.42 * strength);
    else if (p.kind === 'lighthouse') glow(p.x, p.y - 275, 230, 0.46 * strength);
    else if (p.kind === 'shrine') {
      const lit = state.shrinesLit.some((id) =>
        Math.abs(p.x - ({ sakura: 2640, ridge: 2810, harbour: 2060 })[id]) < 4);
      glow(p.x, p.y - 52, lit ? 185 : 80, (lit ? 0.38 : 0.14) * strength);
    } else if (p.kind === 'house') glow(p.x, p.y - 20, 92, 0.2 * strength);
  }
  for (const v of state.vehicles) {
    if (v.x >= left && v.x <= right && v.y >= top && v.y <= bottom) {
      glow(v.x, v.y - 18, 108, 0.3 * strength);
    }
  }
  // The keeper's lantern: the warm pool the player walks in.
  const p = state.player;
  const lx = state.riding ? p.x : p.x + p.facing * 24;
  const ly = p.y - (state.riding ? 34 : 30) + Math.sin(time * 3) * 2;
  glow(lx, ly, 150, 0.34 * strength);
  glow(lx, ly, 56, 0.36 * strength);
  g.restore();
}

function drawSkyWash(g, view, state, time, darkness) {
  const { width, height } = view;
  const dusk = clamp(1 - Math.abs(Math.sin(state.dayPhase * Math.PI * 2)) * 2.4, 0, 1);
  if (dusk > 0.05) {
    g.fillStyle = `rgba(255,140,80,${0.16 * dusk})`;
    g.fillRect(0, 0, width, height);
  }
  if (darkness > 0.03) {
    g.fillStyle = `rgba(10,16,46,${darkness * 0.74})`;
    g.fillRect(0, 0, width, height);
    // Stars and the moon, fixed to the sky.
    g.fillStyle = 'rgba(255,255,255,0.9)';
    let seed = 99;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < 190; i += 1) {
      const x = rnd() * width, y = rnd() * height * 0.62;
      g.globalAlpha = clamp(darkness * 1.15, 0, 1) * (0.45 + 0.55 * Math.abs(Math.sin(time * 2 + i)));
      const s = i % 9 === 0 ? 3.4 : 2.2;
      g.fillRect(x, y, s, s);
    }
    g.globalAlpha = 1;
    if (darkness > 0.45) {
      // Between the compass and the minimap, where it is not covered.
      const mx = width - 318, my = 92;
      const halo = g.createRadialGradient(mx, my, 8, mx, my, 86);
      halo.addColorStop(0, 'rgba(240,238,200,0.4)'); halo.addColorStop(1, 'rgba(240,238,200,0)');
      g.fillStyle = halo; g.beginPath(); g.arc(mx, my, 86, 0, 7); g.fill();
      g.fillStyle = '#fdf6d8';
      g.beginPath(); g.arc(mx, my, 30, 0, 7); g.fill();
      g.fillStyle = 'rgba(16,24,56,0.92)';
      g.beginPath(); g.arc(mx + 16, my - 8, 26, 0, 7); g.fill();
    }
  }
  // Weather: drifting petals in the grove season, rain when a shower passes.
  if (state.weather === 'rain') {
    g.strokeStyle = 'rgba(180,220,255,0.55)'; g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < 150; i += 1) {
      const x = ((i * 173 + time * 420) % (width + 80)) - 40;
      const y = ((i * 311 + time * 760) % (height + 60)) - 30;
      g.moveTo(x, y); g.lineTo(x - 7, y + 22);
    }
    g.stroke();
    g.fillStyle = 'rgba(70,90,120,0.18)'; g.fillRect(0, 0, width, height);
  } else if (state.weather === 'petals') {
    g.fillStyle = 'rgba(247,178,204,0.85)';
    for (let i = 0; i < 70; i += 1) {
      const x = ((i * 197 + time * 46 + Math.sin(time + i) * 30) % (width + 40)) - 20;
      const y = ((i * 149 + time * 34) % (height + 40)) - 20;
      g.beginPath(); g.ellipse(x, y, 6, 3.6, time + i, 0, 7); g.fill();
    }
  }
  if (state.flash > 0) {
    g.fillStyle = `rgba(230,60,60,${state.flash * 0.4})`;
    g.fillRect(0, 0, width, height);
  }
}

export function landmarkNameAt(x, y) {
  let best = null, bestD = 460;
  for (const l of LANDMARKS) {
    const d = Math.hypot(x - l.x, y - l.y);
    if (d < bestD) { bestD = d; best = l; }
  }
  return best;
}
export { lerp };
