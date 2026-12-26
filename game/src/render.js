// Drawing the valley: a pre-rendered terrain painting (grass, lake, roads and
// fields), then everything that stands on it, sorted so nearer things overlap
// farther ones, under a day-night sky with weather.
import { WORLD, COLOURS, FONT } from './config.js';
import { LAKE, BRIDGE, PONDS, ROAD_NODES, ROAD_EDGES, LANDMARKS, pointOnRoad,
  inLake, inPond, nearestRoadDistance } from './world.js';
import { FISHING_SPOTS, CAMPFIRES, spotById } from './fishing.js';
import { BALLOON_DOCK, SKY_RINGS, nearestSkyRing } from './balloon.js';
import { TREASURES, RACE_START, RACE_CHECKPOINTS } from './adventure.js';
import { NOTICE_BOARD, COMMISSIONS } from './commissions.js';
import { DERBY_BOARD, formatDerbyTime } from './derby.js';
import { WORKSHOP, PERMANENT_CRAFTS, hasCraft, craftsOwned } from './workshop.js';
import { GARDEN, GARDEN_SIGN, PLOTS, cropById, plotStage, ripeCount } from './garden.js';
import { WAYSTONES, isWaystoneLit, waystonesLitCount } from './waystones.js';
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
  // Stepping stones where the river bends — the fishing bank.
  g.fillStyle = '#9aa0b4';
  for (const [sx, sy, sr] of [[1962, 1618, 17], [1996, 1652, 13], [2038, 1626, 15], [2072, 1678, 12]]) {
    g.beginPath(); g.ellipse(sx, sy, sr, sr * 0.62, 0.4, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.beginPath(); g.ellipse(sx - 4, sy - 4, sr * 0.5, sr * 0.3, 0.4, 0, 7); g.fill();
    g.fillStyle = '#9aa0b4';
  }
  // The fishing ponds and harbour bay: sandy rim, deep centre, lily pads.
  for (const pond of PONDS) {
    g.fillStyle = '#ecd9a0';
    g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx + 24, pond.ry + 20, 0, 0, 7); g.fill();
    const pw = g.createRadialGradient(pond.x - pond.rx * 0.3, pond.y - pond.ry * 0.3, 20,
      pond.x, pond.y, pond.rx);
    pw.addColorStop(0, '#8fd8e8'); pw.addColorStop(0.65, '#4fb3d9'); pw.addColorStop(1, '#2e86ab');
    g.fillStyle = pw;
    g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx, pond.ry, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3;
    g.beginPath(); g.ellipse(pond.x, pond.y, pond.rx * 0.72, pond.ry * 0.72, 0, 0.4, 2.4); g.stroke();
    if (pond.id !== 'harbour-bay') {
      for (let i = 0; i < 7; i += 1) {
        const lx = pond.x + (rnd() - 0.5) * pond.rx * 1.3;
        const ly = pond.y + (rnd() - 0.5) * pond.ry * 1.3;
        g.fillStyle = '#3f9d63';
        g.beginPath(); g.ellipse(lx, ly, 15, 10, rnd() * 3, 0, 7); g.fill();
        if (i % 3 === 0) {
          g.fillStyle = '#f7b2cc';
          g.beginPath(); g.arc(lx, ly - 3, 5.5, 0, 7); g.fill();
        }
      }
    }
  }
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
  // The lake bridge: its shadow on the water first, then timber and rails.
  g.fillStyle = 'rgba(20,60,90,0.28)';
  g.fillRect(BRIDGE.x1 - 24, BRIDGE.y + 16, BRIDGE.x2 - BRIDGE.x1 + 48, BRIDGE.half * 2);
  g.fillStyle = '#a9744f';
  g.fillRect(BRIDGE.x1 - 40, BRIDGE.y - BRIDGE.half, BRIDGE.x2 - BRIDGE.x1 + 80, BRIDGE.half * 2);
  g.strokeStyle = 'rgba(90,58,36,0.55)'; g.lineWidth = 3;
  for (let x = BRIDGE.x1 - 40; x < BRIDGE.x2 + 40; x += 34) {
    g.beginPath(); g.moveTo(x, BRIDGE.y - BRIDGE.half); g.lineTo(x, BRIDGE.y + BRIDGE.half); g.stroke();
  }
  g.fillStyle = '#7c5233';
  g.fillRect(BRIDGE.x1 - 40, BRIDGE.y - BRIDGE.half - 10, BRIDGE.x2 - BRIDGE.x1 + 80, 12);
  g.fillRect(BRIDGE.x1 - 40, BRIDGE.y + BRIDGE.half - 2, BRIDGE.x2 - BRIDGE.x1 + 80, 12);
  // Village plaza: a festival mosaic of rings and rays around the great lantern.
  g.fillStyle = '#e8d3a2'; g.beginPath(); g.arc(700, 1520, 150, 0, 7); g.fill();
  for (const [r, colour] of [[150, '#c9a86a'], [124, '#d9b878'], [92, '#c9a86a'], [58, '#d9b878']]) {
    g.strokeStyle = colour; g.lineWidth = 6;
    g.beginPath(); g.arc(700, 1520, r, 0, 7); g.stroke();
  }
  g.strokeStyle = 'rgba(201,168,106,0.65)'; g.lineWidth = 4;
  for (let i = 0; i < 12; i += 1) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath();
    g.moveTo(700 + Math.cos(a) * 62, 1520 + Math.sin(a) * 62);
    g.lineTo(700 + Math.cos(a) * 146, 1520 + Math.sin(a) * 146);
    g.stroke();
  }
  g.fillStyle = '#e76f51'; g.beginPath(); g.arc(700, 1520, 26, 0, 7); g.fill();
  g.fillStyle = '#ffd166'; g.beginPath(); g.arc(700, 1520, 15, 0, 7); g.fill();
  // Harbour dock planks over the bay.
  g.fillStyle = '#a9744f'; g.fillRect(1960, 2240, 260, 44);
  g.strokeStyle = 'rgba(90,58,36,0.55)'; g.lineWidth = 3;
  for (let x = 1968; x < 2220; x += 30) {
    g.beginPath(); g.moveTo(x, 2240); g.lineTo(x, 2284); g.stroke();
  }
  g.fillStyle = '#7c5233';
  for (const px of [1972, 2060, 2148, 2210]) g.fillRect(px, 2278, 12, 30);
  // Wheat-field fence line south of the windmill.
  g.strokeStyle = '#8a623d'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(830, 2246); g.quadraticCurveTo(1180, 2306, 1530, 2246); g.stroke();
  g.fillStyle = '#7c5233';
  for (let i = 0; i <= 10; i += 1) {
    const t = i / 10, u = 1 - t;
    const fx = u * u * 830 + 2 * u * t * 1180 + t * t * 1530;
    const fy = u * u * 2246 + 2 * u * t * 2306 + t * t * 2246;
    g.fillRect(fx - 4, fy - 20, 8, 26);
  }
  // Flower drifts: broad washes of colour so the open meadows read as
  // planted festival ground, not flat green, from the ground and the balloon.
  const drifts = [
    [1520, 1620, '#f4a7c3'], [900, 1750, '#ffd166'], [2060, 1980, '#cdb4db'],
    [1100, 1180, '#fff3b0'], [2400, 1850, '#f4a7c3'], [420, 1900, '#ffd166'],
    [1750, 420, '#ffffff'], [2900, 2150, '#cdb4db'],
  ];
  for (const [dx, dy, colour] of drifts) {
    for (let i = 0; i < 90; i += 1) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 210;
      const fx = dx + Math.cos(a) * r, fy = dy + Math.sin(a) * r * 0.62;
      if (inLake(fx, fy, 8) || inPond(fx, fy, 8) || nearestRoadDistance(fx, fy) < 44) continue;
      g.fillStyle = colour; g.globalAlpha = 0.5 + rnd() * 0.5;
      g.beginPath(); g.arc(fx, fy, 3.4 + rnd() * 3.4, 0, 7); g.fill();
    }
    g.globalAlpha = 1;
  }
  // Village garden plots behind the houses: neat rows of greens and pumpkins.
  for (const [gx, gy] of [[452, 1330], [948, 1336], [452, 1712], [948, 1706]]) {
    g.fillStyle = 'rgba(138,98,61,0.55)'; g.fillRect(gx - 56, gy - 34, 112, 68);
    g.strokeStyle = 'rgba(90,58,36,0.5)'; g.lineWidth = 2;
    g.strokeRect(gx - 56, gy - 34, 112, 68);
    for (let row = 0; row < 4; row += 1) {
      for (let col = 0; col < 6; col += 1) {
        g.fillStyle = (row + col) % 4 ? 'rgba(87,167,115,0.85)' : 'rgba(244,132,95,0.85)';
        g.beginPath();
        g.arc(gx - 44 + col * 18, gy - 23 + row * 16, 5, 0, 7); g.fill();
      }
    }
  }
  // Hay bales scattered through the windmill wheat.
  for (const [hx, hy] of [[950, 1960], [1420, 1980], [1020, 2200], [1360, 2220], [1180, 2320]]) {
    g.fillStyle = '#e9c46a'; g.beginPath(); g.arc(hx, hy, 24, 0, 7); g.fill();
    g.strokeStyle = '#c9a227'; g.lineWidth = 3;
    g.beginPath(); g.arc(hx, hy, 15, 0, 7); g.stroke();
    g.beginPath(); g.arc(hx, hy, 7, 0, 7); g.stroke();
  }
  // Ember Ridge lava cracks: the ridge earns its name.
  g.strokeStyle = 'rgba(255,110,50,0.85)'; g.lineWidth = 4; g.lineCap = 'round';
  for (const [cx, cy] of [[2680, 560], [2960, 620], [2810, 660], [2560, 420]]) {
    g.beginPath(); g.moveTo(cx - 60, cy);
    g.lineTo(cx - 18, cy + 16); g.lineTo(cx + 22, cy - 8); g.lineTo(cx + 64, cy + 14);
    g.stroke();
    g.fillStyle = 'rgba(255,170,70,0.9)';
    g.beginPath(); g.arc(cx, cy + 2, 5, 0, 7); g.fill();
  }
  // A stone circle in the castle ruins and moored boats at the harbour.
  g.fillStyle = '#9aa0b4';
  for (let i = 0; i < 9; i += 1) {
    const a = (i / 9) * Math.PI * 2;
    g.save();
    g.translate(3020 + Math.cos(a) * 120, 1060 + Math.sin(a) * 66);
    g.rotate(a);
    g.fillRect(-11, -26, 22, 40);
    g.restore();
  }
  for (const [bx, by, colour] of [[1880, 2360, '#e76f51'], [2240, 2380, '#2a9d8f'], [2060, 2440, '#f4d35e']]) {
    g.fillStyle = colour;
    g.beginPath(); g.ellipse(bx, by, 44, 15, 0.25, 0, 7); g.fill();
    g.fillStyle = '#fff6e3';
    g.beginPath(); g.ellipse(bx, by - 3, 34, 9, 0.25, 0, 7); g.fill();
  }
  for (const flower of scenery.flowers) {
    g.fillStyle = flower.colour;
    g.beginPath(); g.arc(flower.x, flower.y, 4, 0, 7); g.fill();
  }
  // Grass tufts and meadow strokes so open ground never reads as flat fill.
  g.lineCap = 'round';
  for (let i = 0; i < 1500; i += 1) {
    const x = rnd() * WORLD.width, y = rnd() * WORLD.height;
    if (inLake(x, y, 16) || inPond(x, y, 14) || nearestRoadDistance(x, y) < 48) continue;
    g.strokeStyle = `rgba(${52 + rnd() * 40},${118 + rnd() * 46},52,0.5)`;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x, y); g.lineTo(x - 4, y - 10 - rnd() * 7);
    g.moveTo(x + 4, y); g.lineTo(x + 5, y - 12 - rnd() * 7);
    g.moveTo(x + 8, y); g.lineTo(x + 13, y - 9 - rnd() * 6);
    g.stroke();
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

function drawHouse(g, p, darkness, time = 0) {
  const s = p.scale;
  shadow(g, p.x, p.y + 26 * s, 58 * s, 18 * s);
  // Chimney with a lazy curl of smoke, drawn behind the roof.
  g.fillStyle = '#b08968'; g.fillRect(p.x + 24 * s, p.y - 92 * s, 15 * s, 34 * s);
  for (let i = 0; i < 3; i += 1) {
    const rise = ((time * 14 + i * 26 + p.x) % 78);
    g.fillStyle = `rgba(255,250,240,${0.34 - rise / 260})`;
    g.beginPath();
    g.arc(p.x + 31 * s + Math.sin(time + i * 2 + p.x) * 5 + rise * 0.16,
      p.y - 98 * s - rise, (6 + rise * 0.14) * s, 0, 7);
    g.fill();
  }
  g.fillStyle = '#fdf3dd';
  g.fillRect(p.x - 46 * s, p.y - 46 * s, 92 * s, 74 * s);
  g.fillStyle = 'rgba(160,110,60,0.16)';
  g.fillRect(p.x - 46 * s, p.y + 14 * s, 92 * s, 14 * s);
  g.fillStyle = p.colour;
  g.beginPath();
  g.moveTo(p.x - 58 * s, p.y - 42 * s); g.lineTo(p.x, p.y - 96 * s);
  g.lineTo(p.x + 58 * s, p.y - 42 * s); g.closePath(); g.fill();
  g.fillStyle = 'rgba(0,0,0,0.16)';
  g.beginPath();
  g.moveTo(p.x, p.y - 96 * s); g.lineTo(p.x + 58 * s, p.y - 42 * s);
  g.lineTo(p.x, p.y - 42 * s); g.closePath(); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 3 * s; g.lineCap = 'round';
  g.beginPath(); g.moveTo(p.x - 50 * s, p.y - 48 * s); g.lineTo(p.x - 3 * s, p.y - 92 * s); g.stroke();
  // Striped awning over the door, flower boxes under the windows.
  for (let i = 0; i < 4; i += 1) {
    g.fillStyle = i % 2 ? '#fff6e3' : p.colour;
    g.beginPath();
    g.moveTo(p.x - 24 * s + i * 12 * s, p.y - 18 * s);
    g.lineTo(p.x - 12 * s + i * 12 * s, p.y - 18 * s);
    g.lineTo(p.x - 9 * s + i * 12 * s, p.y - 6 * s);
    g.lineTo(p.x - 21 * s + i * 12 * s, p.y - 6 * s);
    g.closePath(); g.fill();
  }
  g.fillStyle = '#7c5233'; g.fillRect(p.x - 13 * s, p.y - 12 * s, 26 * s, 40 * s);
  g.fillStyle = '#ffd166'; g.beginPath(); g.arc(p.x + 7 * s, p.y + 8 * s, 2.6 * s, 0, 7); g.fill();
  const lit = darkness > 0.25;
  g.fillStyle = lit ? '#ffd166' : '#bfe3ea';
  g.fillRect(p.x - 36 * s, p.y - 30 * s, 20 * s, 20 * s);
  g.fillRect(p.x + 16 * s, p.y - 30 * s, 20 * s, 20 * s);
  g.strokeStyle = '#7c5233'; g.lineWidth = 2.5;
  g.strokeRect(p.x - 36 * s, p.y - 30 * s, 20 * s, 20 * s);
  g.strokeRect(p.x + 16 * s, p.y - 30 * s, 20 * s, 20 * s);
  g.beginPath();
  g.moveTo(p.x - 26 * s, p.y - 30 * s); g.lineTo(p.x - 26 * s, p.y - 10 * s);
  g.moveTo(p.x + 26 * s, p.y - 30 * s); g.lineTo(p.x + 26 * s, p.y - 10 * s);
  g.stroke();
  for (const wx of [-36, 16]) {
    g.fillStyle = '#8a623d'; g.fillRect(p.x + wx * s, p.y - 9 * s, 20 * s, 6 * s);
    g.fillStyle = '#ef7aa0';
    for (let i = 0; i < 3; i += 1) {
      g.beginPath(); g.arc(p.x + (wx + 4 + i * 6) * s, p.y - 10 * s, 3 * s, 0, 7); g.fill();
    }
  }
  // A paper lantern by the door — every house keeps one lit for the festival.
  const lx = p.x + 22 * s, ly = p.y - 2 * s + Math.sin(time * 2.4 + p.x) * 1.6;
  const glow = g.createRadialGradient(lx, ly, 2, lx, ly, 34 * s);
  glow.addColorStop(0, `rgba(255,190,90,${0.3 + darkness * 0.55})`);
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(lx, ly, 34 * s, 0, 7); g.fill();
  g.fillStyle = '#ffb347';
  g.beginPath(); g.ellipse(lx, ly, 7 * s, 9 * s, 0, 0, 7); g.fill();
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
  // A touch larger than the scenery scale, so the keeper reads at a glance.
  g.save();
  g.translate(x, y); g.scale(1.16, 1.16); g.translate(-x, -y);
  shadow(g, x, y + 4, 20, 7);
  if (isPlayer) { // a swishing cat tail behind the keeper
    g.strokeStyle = '#e8a15c'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x - facing * 12, y - 22 - bob);
    g.quadraticCurveTo(x - facing * 30, y - 16 - bob + Math.sin(time * 4) * 4,
      x - facing * 34, y - 34 - bob + Math.sin(time * 4 + 1) * 5);
    g.stroke();
    g.fillStyle = '#fff6e3';
    g.beginPath();
    g.arc(x - facing * 34, y - 34 - bob + Math.sin(time * 4 + 1) * 5, 4.5, 0, 7); g.fill();
  }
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
  if (isPlayer) { // the keeper's red festival scarf, fluttering as she runs
    const flutter = Math.sin(time * (moving ? 9 : 3)) * (moving ? 6 : 2.5);
    g.fillStyle = '#e63946';
    g.beginPath();
    g.moveTo(x - facing * 8, y - 50 - bob);
    g.quadraticCurveTo(x - facing * 30, y - 44 - bob + flutter,
      x - facing * 38, y - 30 - bob + flutter * 1.4);
    g.lineTo(x - facing * 26, y - 26 - bob + flutter);
    g.quadraticCurveTo(x - facing * 16, y - 36 - bob, x - facing * 6, y - 40 - bob);
    g.closePath(); g.fill();
    g.beginPath(); g.ellipse(x, y - 48 - bob, 13, 6, 0, 0, 7); g.fill();
    g.fillStyle = '#ffd166';
    g.beginPath(); g.arc(x + facing * 6, y - 44 - bob, 3.4, 0, 7); g.fill();
  }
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
  g.restore();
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

// ---- festival dressing & the fishing life -----------------------------------
const LANTERN_COLOURS = ['#ffb347', '#ef7aa0', '#2ec4b6', '#ffd166', '#f4845f'];

/** A sagging string of paper lanterns between two poles — the festival look. */
function drawLanternString(g, x1, y1, x2, y2, time, darkness) {
  g.strokeStyle = '#4a3a2a'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x1, y1); g.lineTo(x1, y1 - 118); g.stroke();
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2, y2 - 118); g.stroke();
  const top1 = y1 - 118, top2 = y2 - 118;
  const sag = Math.hypot(x2 - x1, y2 - y1) * 0.16;
  g.strokeStyle = 'rgba(60,44,30,0.8)'; g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x1, top1);
  g.quadraticCurveTo((x1 + x2) / 2, (top1 + top2) / 2 + sag * 2, x2, top2);
  g.stroke();
  const count = Math.max(4, Math.floor(Math.hypot(x2 - x1, y2 - y1) / 46));
  for (let i = 1; i < count; i += 1) {
    const t = i / count, u = 1 - t;
    const lx = u * u * x1 + 2 * u * t * ((x1 + x2) / 2) + t * t * x2;
    const ly = u * u * top1 + 2 * u * t * ((top1 + top2) / 2 + sag * 2) + t * t * top2;
    const bob = Math.sin(time * 2.2 + i * 1.7 + x1) * 2.4;
    const glow = g.createRadialGradient(lx, ly + 16 + bob, 2, lx, ly + 16 + bob, 40);
    glow.addColorStop(0, `rgba(255,196,92,${0.22 + darkness * 0.6})`);
    glow.addColorStop(1, 'rgba(255,196,92,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(lx, ly + 16 + bob, 40, 0, 7); g.fill();
    g.strokeStyle = 'rgba(60,44,30,0.8)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(lx, ly); g.lineTo(lx, ly + 7 + bob); g.stroke();
    g.fillStyle = LANTERN_COLOURS[i % LANTERN_COLOURS.length];
    g.beginPath(); g.ellipse(lx, ly + 17 + bob, 10, 12.5, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(160,70,40,0.55)'; g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(lx, ly + 17 + bob, 5, 12.5, 0, 0, 7); g.stroke();
  }
}

function drawMarketStall(g, x, y, colour, time, darkness) {
  shadow(g, x, y + 22, 62, 16);
  g.fillStyle = '#8a623d'; g.fillRect(x - 52, y - 6, 104, 30);
  g.fillStyle = '#a9744f'; g.fillRect(x - 52, y - 12, 104, 10);
  for (const dx of [-50, 50]) {
    g.fillStyle = '#7c5233'; g.fillRect(x + dx - 3, y - 76, 6, 66);
  }
  for (let i = 0; i < 6; i += 1) {
    g.fillStyle = i % 2 ? '#fff6e3' : colour;
    g.beginPath();
    g.moveTo(x - 62 + i * 21, y - 74);
    g.lineTo(x - 41 + i * 21, y - 74);
    g.lineTo(x - 36 + i * 21, y - 48 + Math.sin(time * 3 + i) * 1.6);
    g.lineTo(x - 57 + i * 21, y - 48 + Math.sin(time * 3 + i) * 1.6);
    g.closePath(); g.fill();
  }
  // Crates of festival goods on the counter.
  const goods = ['#e76f51', '#ffd166', '#2ec4b6', '#ef7aa0', '#f4a261'];
  goods.forEach((c, i) => {
    g.fillStyle = c;
    g.beginPath(); g.arc(x - 36 + i * 18, y - 18 - (i % 2) * 7, 8, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.45)';
    g.beginPath(); g.arc(x - 39 + i * 18, y - 21 - (i % 2) * 7, 2.6, 0, 7); g.fill();
  });
  for (const dx of [-58, 58]) {
    const ly = y - 34 + Math.sin(time * 2.6 + dx) * 2;
    const glow = g.createRadialGradient(x + dx, ly, 2, x + dx, ly, 36);
    glow.addColorStop(0, `rgba(255,196,92,${0.25 + darkness * 0.55})`);
    glow.addColorStop(1, 'rgba(255,196,92,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x + dx, ly, 36, 0, 7); g.fill();
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(x + dx, ly, 8, 10, 0, 0, 7); g.fill();
  }
}

function drawCampfire(g, fire, time, darkness) {
  const { x, y } = fire;
  shadow(g, x, y + 10, 40, 12);
  const glow = g.createRadialGradient(x, y - 14, 4, x, y - 14, 120);
  glow.addColorStop(0, `rgba(255,150,60,${0.18 + darkness * 0.32})`);
  glow.addColorStop(1, 'rgba(255,150,60,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(x, y - 14, 120, 0, 7); g.fill();
  g.fillStyle = '#9aa0b4';
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * 30, y + Math.sin(a) * 13, 10, 7, a, 0, 7);
    g.fill();
  }
  g.strokeStyle = '#7c5233'; g.lineWidth = 9; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x - 22, y + 6); g.lineTo(x + 20, y - 6); g.stroke();
  g.beginPath(); g.moveTo(x + 22, y + 6); g.lineTo(x - 20, y - 6); g.stroke();
  // Three flickering flame tongues.
  const flick = Math.sin(time * 11 + x) * 4 + Math.sin(time * 23 + y) * 2.4;
  const flame = (w, h, colour, sway) => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(x - w, y - 2);
    g.quadraticCurveTo(x - w * 0.4, y - h * 0.6, x + sway, y - h);
    g.quadraticCurveTo(x + w * 0.5, y - h * 0.55, x + w, y - 2);
    g.quadraticCurveTo(x, y + 7, x - w, y - 2);
    g.fill();
  };
  flame(19, 52 + flick, '#e76f51', flick * 0.7);
  flame(13, 40 + flick * 0.8, '#f4a261', flick * 0.5);
  flame(7.5, 27 + flick * 0.6, '#ffd166', flick * 0.35);
  // Rising sparks and a thread of smoke.
  for (let i = 0; i < 6; i += 1) {
    const rise = ((time * 34 + i * 31 + x) % 96);
    g.fillStyle = `rgba(255,190,90,${0.85 - rise / 120})`;
    g.beginPath();
    g.arc(x + Math.sin(time * 3 + i * 2.4) * (4 + rise * 0.12), y - 26 - rise, 2.4, 0, 7);
    g.fill();
  }
  // A cooking pot on a tripod — this is where catches become meals.
  g.strokeStyle = '#4a3a2a'; g.lineWidth = 4;
  g.beginPath(); g.moveTo(x - 26, y + 4); g.lineTo(x, y - 62); g.stroke();
  g.beginPath(); g.moveTo(x + 26, y + 4); g.lineTo(x, y - 62); g.stroke();
  g.beginPath(); g.moveTo(x, y - 62); g.lineTo(x, y - 40); g.stroke();
  g.fillStyle = '#33415c';
  g.beginPath(); g.ellipse(x, y - 34, 17, 12, 0, 0, 7); g.fill();
  g.fillStyle = '#5a6b8c';
  g.beginPath(); g.ellipse(x, y - 41, 15, 5, 0, 0, 7); g.fill();
}

/** A fishing bank: signpost, ripples where fish rise, shadows circling. */
function drawFishingSpot(g, spot, time) {
  const dx = spot.castX - spot.x, dy = spot.castY - spot.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  // Short plank jetty reaching toward the cast point.
  g.save();
  g.translate(spot.x, spot.y); g.rotate(Math.atan2(uy, ux));
  g.fillStyle = '#a9744f'; g.fillRect(-14, -17, 74, 34);
  g.strokeStyle = 'rgba(90,58,36,0.55)'; g.lineWidth = 3;
  for (let px = -6; px < 58; px += 16) {
    g.beginPath(); g.moveTo(px, -17); g.lineTo(px, 17); g.stroke();
  }
  g.fillStyle = '#7c5233';
  g.fillRect(46, -21, 9, 9); g.fillRect(46, 12, 9, 9);
  g.restore();
  // Signpost with a painted fish.
  const sx = spot.x - uy * 44, sy = spot.y + ux * 44;
  g.fillStyle = '#7c5233'; g.fillRect(sx - 3, sy - 44, 6, 46);
  g.fillStyle = '#fdf3dd';
  g.beginPath(); g.roundRect(sx - 24, sy - 72, 48, 32, 7); g.fill();
  g.strokeStyle = '#c9a86a'; g.lineWidth = 2.5;
  g.beginPath(); g.roundRect(sx - 24, sy - 72, 48, 32, 7); g.stroke();
  g.font = '21px serif'; g.textAlign = 'center';
  g.fillText('🎣', sx, sy - 48);
  // Expanding ripple rings and a circling fish shadow at the cast point.
  for (let i = 0; i < 3; i += 1) {
    const phase = ((time * 0.55 + i / 3 + spot.x * 0.001) % 1);
    g.strokeStyle = `rgba(255,255,255,${0.55 * (1 - phase)})`;
    g.lineWidth = 2.6;
    g.beginPath();
    g.ellipse(spot.castX, spot.castY, 14 + phase * 52, (14 + phase * 52) * 0.42, 0, 0, 7);
    g.stroke();
  }
  const fa = time * 0.9 + spot.x;
  const fx = spot.castX + Math.cos(fa) * 44, fy = spot.castY + Math.sin(fa) * 20;
  g.save(); g.translate(fx, fy); g.rotate(Math.atan2(Math.cos(fa) * 20, -Math.sin(fa) * 44));
  g.fillStyle = 'rgba(24,70,100,0.5)';
  g.beginPath(); g.ellipse(0, 0, 17, 6.5, 0, 0, 7); g.fill();
  g.beginPath(); g.moveTo(-15, 0); g.lineTo(-25, -7); g.lineTo(-25, 7); g.closePath(); g.fill();
  g.restore();
}

/** Animated sparkle and drifting light on every water surface. */
function drawWaterLife(g, time, darkness) {
  const sparkle = (cx, cy, rx, ry, n, seed) => {
    for (let i = 0; i < n; i += 1) {
      const a = seed + i * 2.39996;
      const r = Math.sqrt(((i * 37 + seed * 91) % 100) / 100);
      const x = cx + Math.cos(a) * rx * r * 0.92;
      const y = cy + Math.sin(a) * ry * r * 0.92;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.2 + i * 1.9 + seed));
      g.strokeStyle = darkness > 0.4
        ? `rgba(255,210,130,${0.5 * tw})` : `rgba(255,255,255,${0.55 * tw})`;
      g.lineWidth = 2.6; g.lineCap = 'round';
      const w = 9 + (i % 4) * 5;
      g.beginPath(); g.moveTo(x - w, y); g.lineTo(x + w, y); g.stroke();
    }
  };
  sparkle(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 64, 3);
  for (const pond of PONDS) sparkle(pond.x, pond.y, pond.rx, pond.ry, 18, pond.x * 0.01);
  // Three ducks paddling a slow circuit of Mirror Lake, wakes behind them.
  for (let i = 0; i < 3; i += 1) {
    const a = time * 0.07 + i * 2.1;
    const x = LAKE.x + Math.cos(a) * 300, y = LAKE.y + Math.sin(a) * 168;
    const heading = Math.atan2(Math.cos(a) * 168, -Math.sin(a) * 300);
    g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 2.4;
    g.beginPath();
    g.ellipse(x - Math.cos(heading) * 20, y - Math.sin(heading) * 20, 24, 9, heading, 0, 7);
    g.stroke();
    g.save(); g.translate(x, y); g.rotate(heading);
    g.fillStyle = '#fff6e3';
    g.beginPath(); g.ellipse(0, 0, 17, 10, 0, 0, 7); g.fill();
    g.beginPath(); g.arc(14, -5, 7, 0, 7); g.fill();
    g.fillStyle = '#f4a261';
    g.beginPath(); g.moveTo(20, -5); g.lineTo(29, -2.5); g.lineTo(20, 0); g.closePath(); g.fill();
    g.fillStyle = '#22303f';
    g.beginPath(); g.arc(16, -7, 1.7, 0, 7); g.fill();
    g.restore();
  }
}

/** Butterflies by day, fireflies and floating lanterns after dusk. */
function drawAmbientLife(g, view, state, time, darkness) {
  const { camX, camY, zoom, width, height } = view;
  const left = camX - width / zoom / 2 - 80, right = camX + width / zoom / 2 + 80;
  const top = camY - height / zoom / 2 - 80, bottom = camY + height / zoom / 2 + 80;
  const inView = (x, y) => x > left && x < right && y > top && y < bottom;
  if (darkness < 0.45) {
    // Butterflies working the flower meadows and sakura grove.
    const meadows = [[900, 1750], [2640, 1640], [1520, 1620], [610, 760], [2060, 2150]];
    for (let i = 0; i < 16; i += 1) {
      const home = meadows[i % meadows.length];
      const x = home[0] + Math.sin(time * 0.5 + i * 2.7) * 190 + Math.sin(time * 2.3 + i) * 26;
      const y = home[1] + Math.cos(time * 0.42 + i * 1.9) * 120 - 46 + Math.sin(time * 3.1 + i) * 12;
      if (!inView(x, y)) continue;
      const flap = Math.abs(Math.sin(time * 13 + i * 2)) * 0.85 + 0.15;
      g.fillStyle = LANTERN_COLOURS[i % LANTERN_COLOURS.length];
      for (const s of [-1, 1]) {
        g.beginPath();
        g.ellipse(x + s * 7 * flap, y, 8 * flap, 5.5, s * 0.5, 0, 7);
        g.fill();
      }
      g.fillStyle = '#33415c';
      g.beginPath(); g.ellipse(x, y, 2.2, 6, 0, 0, 7); g.fill();
    }
    // Two distant bird flocks crossing the valley, north and south.
    for (let i = 0; i < 13; i += 1) {
      const south = i >= 7;
      const j = south ? i - 7 : i;
      const x = south
        ? WORLD.width + 250 - ((time * 36 + j * 58) % (WORLD.width + 500))
        : ((time * 42 + j * 54) % (WORLD.width + 500)) - 250;
      const y = (south ? 2050 : 420) + (j % 3) * 44 +
        Math.sin(time * 2 + i) * 10 - Math.abs(j - 3) * 16;
      if (!inView(x, y)) continue;
      const flap = Math.sin(time * 7 + i * 1.3) * 7;
      g.strokeStyle = 'rgba(34,48,63,0.75)'; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x - 15, y + flap); g.quadraticCurveTo(x - 5, y - 5, x, y);
      g.quadraticCurveTo(x + 5, y - 5, x + 15, y + flap);
      g.stroke();
    }
  }
  if (darkness > 0.18) {
    // Fireflies rising over pinewood, harbour and village.
    const grounds = [[610, 700], [2060, 2210], [700, 1520], [2640, 1640], [1760, 1330]];
    for (let i = 0; i < 52; i += 1) {
      const home = grounds[i % grounds.length];
      const x = home[0] + Math.sin(time * 0.34 + i * 2.39) * 300;
      const y = home[1] + Math.cos(time * 0.27 + i * 1.71) * 190 - 30;
      if (!inView(x, y)) continue;
      const pulse = Math.max(0, Math.sin(time * 2.4 + i * 2.8));
      const glow = g.createRadialGradient(x, y, 1, x, y, 17);
      glow.addColorStop(0, `rgba(255,240,150,${0.75 * pulse * darkness})`);
      glow.addColorStop(1, 'rgba(255,240,150,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(x, y, 17, 0, 7); g.fill();
      g.fillStyle = `rgba(255,246,180,${pulse})`;
      g.beginPath(); g.arc(x, y, 2.4, 0, 7); g.fill();
    }
    // Festival lanterns drifting up from the village and across the lake.
    for (let i = 0; i < 22; i += 1) {
      const homeX = i % 2 ? 700 : 1760, homeY = i % 2 ? 1520 : 1060;
      const rise = ((time * 17 + i * 173) % 560);
      const x = homeX + Math.sin(i * 2.7) * 430 + Math.sin(time * 0.6 + i) * 34 + rise * 0.22;
      const y = homeY - rise + Math.cos(i * 1.9) * 90;
      if (!inView(x, y)) continue;
      const fade = clamp(darkness * 1.6, 0, 1) * clamp(1 - rise / 620, 0.25, 1);
      const glow = g.createRadialGradient(x, y, 2, x, y, 38);
      glow.addColorStop(0, `rgba(255,196,92,${0.55 * fade})`);
      glow.addColorStop(1, 'rgba(255,196,92,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(x, y, 38, 0, 7); g.fill();
      g.globalAlpha = fade;
      g.fillStyle = LANTERN_COLOURS[i % LANTERN_COLOURS.length];
      g.beginPath(); g.ellipse(x, y, 9, 11.5, Math.sin(time + i) * 0.12, 0, 7); g.fill();
      g.globalAlpha = 1;
    }
  }
}

/** The keeper's rod, sagging line and bobber while a cast is out. */
function drawFishingLine(g, state, time) {
  if (!state.fishing) return;
  const spot = spotById(state.fishing.spotId);
  const p = state.player;
  const handX = p.x + p.facing * 20, handY = p.y - 52;
  const tipX = handX + (spot.castX - p.x) * 0.24;
  const tipY = handY - 58 + (spot.castY - p.y) * 0.1;
  const bobY = spot.castY + Math.sin(time * 3.2) * 3;
  g.strokeStyle = '#7c5233'; g.lineWidth = 4.5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(handX - p.facing * 14, handY + 16); g.lineTo(tipX, tipY); g.stroke();
  g.strokeStyle = 'rgba(255,250,235,0.85)'; g.lineWidth = 1.8;
  g.beginPath();
  g.moveTo(tipX, tipY);
  g.quadraticCurveTo((tipX + spot.castX) / 2, Math.max(tipY, bobY) + 26, spot.castX, bobY);
  g.stroke();
  g.fillStyle = '#e63946';
  g.beginPath(); g.arc(spot.castX, bobY, 7, Math.PI, 0); g.fill();
  g.fillStyle = '#fff6e3';
  g.beginPath(); g.arc(spot.castX, bobY, 7, 0, Math.PI); g.fill();
  if (state.fishing.phase === 'bite') {
    const bounce = Math.abs(Math.sin(time * 9)) * 10;
    g.font = 'bold 44px ' + FONT; g.textAlign = 'center';
    g.strokeStyle = 'rgba(34,48,63,0.9)'; g.lineWidth = 7;
    g.strokeText('!', spot.castX, bobY - 34 - bounce);
    g.fillStyle = '#ffcf5c';
    g.fillText('!', spot.castX, bobY - 34 - bounce);
    g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 3;
    g.beginPath();
    g.ellipse(spot.castX, bobY + 4, 30 + bounce, 13 + bounce * 0.4, 0, 0, 7);
    g.stroke();
  }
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

/** The balloon's wooden dock: a round platform, crates and a signpost. */
function drawBalloonDock(g, time) {
  const { x, y } = BALLOON_DOCK;
  g.fillStyle = 'rgba(30,50,35,0.25)';
  g.beginPath(); g.ellipse(x + 8, y + 34, 96, 30, 0, 0, 7); g.fill();
  g.fillStyle = '#a9744f';
  g.beginPath(); g.ellipse(x, y + 22, 94, 42, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(90,58,36,0.6)'; g.lineWidth = 3;
  for (const r of [30, 58, 86]) {
    g.beginPath(); g.ellipse(x, y + 22, r, r * 0.45, 0, 0, 7); g.stroke();
  }
  g.strokeStyle = '#ffcf5c'; g.lineWidth = 4; g.setLineDash([12, 10]);
  g.beginPath(); g.ellipse(x, y + 22, 72, 33, 0, 0, 7); g.stroke();
  g.setLineDash([]);
  // Crates, sandbags and the signpost keepers navigate by.
  g.fillStyle = '#c9a86a'; g.fillRect(x - 118, y + 6, 34, 30);
  g.fillStyle = '#a9744f'; g.fillRect(x - 110, y - 18, 28, 26);
  g.fillStyle = '#8d93a8';
  for (const dx of [92, 116]) {
    g.beginPath(); g.ellipse(x + dx, y + 30, 15, 11, 0.4, 0, 7); g.fill();
  }
  g.fillStyle = '#7c5233'; g.fillRect(x + 104, y - 58, 7, 74);
  g.fillStyle = '#fdf3dd';
  g.beginPath(); g.roundRect(x + 84, y - 92, 92, 36, 9); g.fill();
  g.strokeStyle = '#c9a86a'; g.lineWidth = 2.5; g.stroke();
  g.font = `bold 17px ${FONT}`; g.textAlign = 'center'; g.fillStyle = '#22303f';
  g.fillText('🎈 Balloon', x + 130, y - 68);
  // Bunting from the signpost, fluttering.
  for (let i = 0; i < 6; i += 1) {
    const bx = x + 108 - i * 26, by = y - 56 + Math.sin(i * 0.9) * 7 + i * 2;
    g.fillStyle = LANTERN_COLOURS[i % LANTERN_COLOURS.length];
    g.beginPath();
    g.moveTo(bx, by); g.lineTo(bx - 20, by + 3 + Math.sin(time * 5 + i) * 2);
    g.lineTo(bx - 10, by + 16); g.closePath(); g.fill();
  }
}

/**
 * The festival balloon: a striped envelope with a lantern emblem, ropes, a
 * wicker basket and (while flying) the keeper peeking over the rim. Altitude
 * lifts the whole craft and shrinks its ground shadow, so height reads.
 */
function drawBalloon(g, state, time, darkness) {
  const b = state.balloon;
  const lift = b.alt * 205 + Math.sin(time * 1.4) * 5 * (0.3 + b.alt);
  const sway = Math.sin(time * 0.8) * 4 * b.alt;
  const x = b.x + sway, basketY = b.y - lift;
  // Ground shadow, offset by the low sun and shrinking with altitude.
  g.fillStyle = `rgba(30,50,35,${0.3 - b.alt * 0.13})`;
  g.beginPath();
  g.ellipse(b.x + 46 + b.alt * 60, b.y + 30, 84 - b.alt * 26, 26 - b.alt * 8, 0, 0, 7);
  g.fill();
  const envY = basketY - 178, envRx = 94, envRy = 108;
  // Envelope glow after dark: the balloon is a lantern too.
  if (darkness > 0.15) {
    const glow = g.createRadialGradient(x, envY, 10, x, envY, 190);
    glow.addColorStop(0, `rgba(255,190,90,${0.4 * darkness})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x, envY, 190, 0, 7); g.fill();
  }
  // Striped envelope, clipped to its balloon silhouette.
  g.save();
  g.beginPath();
  g.moveTo(x - 34, envY + envRy - 8);
  g.bezierCurveTo(x - envRx - 14, envY + 30, x - envRx + 8, envY - envRy + 26, x, envY - envRy);
  g.bezierCurveTo(x + envRx - 8, envY - envRy + 26, x + envRx + 14, envY + 30, x + 34, envY + envRy - 8);
  g.closePath(); g.clip();
  const stripes = ['#e63946', '#ffb347', '#fff6e3', '#2ec4b6', '#ef7aa0', '#ffd166', '#e63946'];
  stripes.forEach((colour, i) => {
    g.fillStyle = colour;
    const sx = x - envRx + (i * envRx * 2) / stripes.length;
    g.fillRect(sx, envY - envRy - 4, (envRx * 2) / stripes.length + 1, envRy * 2 + 12);
  });
  // Shading: bright shoulder to the west, soft shadow to the east.
  const shade = g.createLinearGradient(x - envRx, envY, x + envRx, envY);
  shade.addColorStop(0, 'rgba(255,255,255,0.34)');
  shade.addColorStop(0.45, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(60,30,60,0.3)');
  g.fillStyle = shade;
  g.fillRect(x - envRx - 16, envY - envRy - 4, envRx * 2 + 32, envRy * 2 + 16);
  // The lantern emblem at the envelope's heart.
  g.fillStyle = 'rgba(255,246,227,0.92)';
  g.beginPath(); g.arc(x, envY + 6, 37, 0, 7); g.fill();
  g.fillStyle = '#ffb347';
  g.beginPath(); g.ellipse(x, envY + 6, 19, 25, 0, 0, 7); g.fill();
  g.strokeStyle = '#e76f51'; g.lineWidth = 3;
  g.beginPath(); g.ellipse(x, envY + 6, 10, 25, 0, 0, 7); g.stroke();
  g.fillStyle = '#7c5233';
  g.fillRect(x - 11, envY - 23, 22, 6); g.fillRect(x - 11, envY + 29, 22, 6);
  g.restore();
  g.strokeStyle = 'rgba(90,40,50,0.45)'; g.lineWidth = 3;
  g.beginPath();
  g.moveTo(x - 34, envY + envRy - 8);
  g.bezierCurveTo(x - envRx - 14, envY + 30, x - envRx + 8, envY - envRy + 26, x, envY - envRy);
  g.bezierCurveTo(x + envRx - 8, envY - envRy + 26, x + envRx + 14, envY + 30, x + 34, envY + envRy - 8);
  g.stroke();
  // Pennant at the crown.
  g.strokeStyle = '#7c5233'; g.lineWidth = 3.4;
  g.beginPath(); g.moveTo(x, envY - envRy); g.lineTo(x, envY - envRy - 30); g.stroke();
  g.fillStyle = '#e63946';
  g.beginPath();
  g.moveTo(x, envY - envRy - 30);
  g.quadraticCurveTo(x + 26, envY - envRy - 24 + Math.sin(time * 6) * 3, x + 40, envY - envRy - 16);
  g.quadraticCurveTo(x + 20, envY - envRy - 13, x, envY - envRy - 8);
  g.closePath(); g.fill();
  // Ropes and burner.
  g.strokeStyle = 'rgba(90,58,36,0.85)'; g.lineWidth = 3;
  for (const [rx, bx] of [[-32, -30], [-12, -14], [12, 14], [32, 30]]) {
    g.beginPath(); g.moveTo(x + rx, envY + envRy - 10); g.lineTo(x + bx, basketY - 26); g.stroke();
  }
  if (state.flying || b.alt > 0.04) {
    const flame = 16 + Math.sin(time * 17) * 5;
    const grad = g.createRadialGradient(x, basketY - 44, 2, x, basketY - 44, 34);
    grad.addColorStop(0, 'rgba(255,220,130,0.95)');
    grad.addColorStop(0.5, 'rgba(255,140,60,0.75)');
    grad.addColorStop(1, 'rgba(255,110,50,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x - 11, basketY - 30);
    g.quadraticCurveTo(x, basketY - 30 - flame * 2, x + 11, basketY - 30);
    g.closePath(); g.fill();
  }
  g.fillStyle = '#33415c'; g.fillRect(x - 9, basketY - 34, 18, 12);
  // The keeper peeking over the basket rim while airborne.
  if (state.flying) {
    const hy = basketY - 44 + Math.sin(time * 2.2) * 1.6;
    g.fillStyle = '#2ec4b6';
    g.beginPath(); g.ellipse(x, hy + 22, 15, 13, 0, 0, 7); g.fill();
    g.fillStyle = '#e63946';
    g.beginPath(); g.ellipse(x, hy + 13, 12, 5.5, 0, 0, 7); g.fill();
    g.fillStyle = '#f6c177';
    g.beginPath(); g.arc(x, hy, 14, 0, 7); g.fill();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + s * 12, hy - 8); g.lineTo(x + s * 15, hy - 26);
      g.lineTo(x + s * 3, hy - 14); g.closePath(); g.fill();
      g.fillStyle = '#ef7aa0';
      g.beginPath();
      g.moveTo(x + s * 10, hy - 10); g.lineTo(x + s * 12, hy - 20);
      g.lineTo(x + s * 5, hy - 13); g.closePath(); g.fill();
      g.fillStyle = '#f6c177';
    }
    g.fillStyle = '#22303f';
    g.beginPath(); g.arc(x - 5, hy - 1, 2.1, 0, 7); g.fill();
    g.beginPath(); g.arc(x + 5, hy - 1, 2.1, 0, 7); g.fill();
    g.strokeStyle = '#22303f'; g.lineWidth = 1.8;
    g.beginPath(); g.arc(x, hy + 5, 4, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.fillStyle = 'rgba(244,143,177,0.65)';
    g.beginPath(); g.arc(x - 9, hy + 4, 3.4, 0, 7); g.fill();
    g.beginPath(); g.arc(x + 10, hy + 4, 3.4, 0, 7); g.fill();
    // Miso peeks over the basket rim beside the keeper, ears up at the view.
    const mx = x + 27, my = basketY - 34 + Math.sin(time * 2.8) * 1.6;
    g.fillStyle = '#f2a24b';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(mx + s * 8, my - 6); g.lineTo(mx + s * 10, my - 18);
      g.lineTo(mx + s * 1, my - 10); g.closePath(); g.fill();
    }
    g.beginPath(); g.arc(mx, my, 11, 0, 7); g.fill();
    g.fillStyle = '#fff1dc';
    g.beginPath(); g.ellipse(mx, my + 4.5, 6.5, 5, 0, 0, 7); g.fill();
    g.fillStyle = '#22303f';
    g.beginPath(); g.arc(mx - 4, my - 1.5, 1.8, 0, 7); g.fill();
    g.beginPath(); g.arc(mx + 4, my - 1.5, 1.8, 0, 7); g.fill();
    g.fillStyle = '#ef7aa0';
    g.beginPath(); g.ellipse(mx, my + 2.5, 2, 1.5, 0, 0, 7); g.fill();
  }
  // Wicker basket with a lantern hanging off each side.
  g.fillStyle = '#a9744f';
  g.beginPath();
  g.moveTo(x - 36, basketY - 28); g.lineTo(x + 36, basketY - 28);
  g.lineTo(x + 29, basketY + 22); g.lineTo(x - 29, basketY + 22);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(90,58,36,0.65)'; g.lineWidth = 2.6;
  for (const dy of [-16, -3, 10]) {
    g.beginPath(); g.moveTo(x - 35, basketY + dy); g.lineTo(x + 35, basketY + dy); g.stroke();
  }
  for (const dx of [-22, -8, 8, 22]) {
    g.beginPath(); g.moveTo(x + dx, basketY - 27); g.lineTo(x + dx * 0.85, basketY + 21); g.stroke();
  }
  g.fillStyle = '#7c5233'; g.fillRect(x - 39, basketY - 33, 78, 9);
  for (const s of [-1, 1]) {
    const lx = x + s * 46, ly = basketY - 6 + Math.sin(time * 3 + s) * 3;
    g.strokeStyle = '#7c5233'; g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(x + s * 36, basketY - 26); g.lineTo(lx, ly - 12); g.stroke();
    const grad = g.createRadialGradient(lx, ly, 2, lx, ly, 40);
    grad.addColorStop(0, 'rgba(255,205,92,0.8)'); grad.addColorStop(1, 'rgba(255,205,92,0)');
    g.fillStyle = grad; g.beginPath(); g.arc(lx, ly, 40, 0, 7); g.fill();
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(lx, ly, 10, 13, 0, 0, 7); g.fill();
  }
}

/** Golden sky rings hung over the landmarks, waiting for the balloon. */
function drawSkyRings(g, state, time, view) {
  const next = state.flying ? nearestSkyRing(state) : null;
  for (const ring of SKY_RINGS) {
    if (state.skyRings.includes(ring.id)) continue;
    const bob = Math.sin(time * 1.6 + ring.x * 0.01) * 8;
    const cy = ring.y - 205 + bob;
    if (ring.x < view.left || ring.x > view.right || cy < view.top || cy > view.bottom) continue;
    const isNext = next && next.ring.id === ring.id;
    // A soft pillar of light marks the next ring while you are airborne.
    if (isNext) {
      const grad = g.createLinearGradient(0, cy, 0, ring.y + 30);
      grad.addColorStop(0, 'rgba(255,207,92,0.34)');
      grad.addColorStop(1, 'rgba(255,207,92,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(ring.x - 26, cy); g.lineTo(ring.x + 26, cy);
      g.lineTo(ring.x + 58, ring.y + 30); g.lineTo(ring.x - 58, ring.y + 30);
      g.closePath(); g.fill();
    }
    const glow = g.createRadialGradient(ring.x, cy, 8, ring.x, cy, 96);
    glow.addColorStop(0, `rgba(255,207,92,${isNext ? 0.5 : 0.3})`);
    glow.addColorStop(1, 'rgba(255,207,92,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(ring.x, cy, 96, 0, 7); g.fill();
    // The hoop itself, with a festival lantern riding its crown.
    g.strokeStyle = 'rgba(146,96,16,0.9)'; g.lineWidth = 13;
    g.beginPath(); g.ellipse(ring.x, cy, 56, 68, 0, 0, 7); g.stroke();
    g.strokeStyle = '#ffcf5c'; g.lineWidth = 9;
    g.beginPath(); g.ellipse(ring.x, cy, 56, 68, 0, 0, 7); g.stroke();
    g.strokeStyle = 'rgba(255,248,220,0.95)'; g.lineWidth = 3.4;
    g.beginPath(); g.ellipse(ring.x, cy, 56, 68, 0, Math.PI * 1.05, Math.PI * 1.75); g.stroke();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + time * 0.7;
      g.fillStyle = '#fff3c4';
      g.beginPath();
      g.arc(ring.x + Math.cos(a) * 56, cy + Math.sin(a) * 68, 3.6, 0, 7); g.fill();
    }
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(ring.x, cy - 84, 11, 14, 0, 0, 7); g.fill();
    g.strokeStyle = '#e76f51'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(ring.x, cy - 84, 5.5, 14, 0, 0, 7); g.stroke();
    if (isNext) {
      g.font = `bold 19px ${FONT}`; g.textAlign = 'center';
      g.strokeStyle = 'rgba(34,48,63,0.85)'; g.lineWidth = 5;
      g.strokeText(`⭕ ${ring.name}`, ring.x, cy - 112);
      g.fillStyle = '#fff6e3';
      g.fillText(`⭕ ${ring.name}`, ring.x, cy - 112);
    }
  }
}

/**
 * Miso, the companion cat: a ginger tabby with a red collar and bell who
 * bounds after the keeper, sits when she catches up, and pops an excited
 * bubble over her head when her nose finds something hidden.
 */
function drawMiso(g, state, time) {
  const miso = state.miso;
  const { x, y, facing } = miso;
  const run = miso.moving;
  const bob = run ? Math.abs(Math.sin(time * 13)) * 5 : Math.sin(time * 2.4) * 1.4;
  shadow(g, x, y + 4, 24, 8);
  // Tail, held high with a cream tip, swishing faster when she runs.
  g.strokeStyle = '#e8913a'; g.lineWidth = 7; g.lineCap = 'round';
  const swish = Math.sin(time * (run ? 9 : 3.4)) * (run ? 7 : 5);
  g.beginPath();
  g.moveTo(x - facing * 24, y - 18 - bob);
  g.quadraticCurveTo(x - facing * 42, y - 26 - bob + swish,
    x - facing * 40, y - 48 - bob + swish * 1.3);
  g.stroke();
  g.fillStyle = '#fff6e3';
  g.beginPath(); g.arc(x - facing * 40, y - 48 - bob + swish * 1.3, 5, 0, 7); g.fill();
  // Legs: a gallop swing on the move, neat paws when sitting.
  g.strokeStyle = '#d97e2b'; g.lineWidth = 6.5;
  const swing = run ? Math.sin(time * 13) * 11 : 0;
  for (const [lx, phase] of [[-16, 1], [-7, -1], [12, -1], [20, 1]]) {
    g.beginPath();
    g.moveTo(x + lx * facing, y - 14 - bob);
    g.lineTo(x + lx * facing + swing * phase * facing, y - 1);
    g.stroke();
  }
  // Body with tabby stripes and a cream belly.
  g.fillStyle = '#f2a24b';
  g.beginPath(); g.ellipse(x, y - 24 - bob, 27, 17, 0, 0, 7); g.fill();
  g.fillStyle = '#fff1dc';
  g.beginPath(); g.ellipse(x + facing * 4, y - 16 - bob, 18, 9, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(180,100,30,0.75)'; g.lineWidth = 3.4;
  for (const dx of [-14, -4, 6]) {
    g.beginPath();
    g.moveTo(x + dx * facing, y - 39 - bob);
    g.quadraticCurveTo(x + (dx + 3) * facing, y - 30 - bob, x + dx * facing, y - 22 - bob);
    g.stroke();
  }
  // Head: ears, stripes, whiskers and a very pleased face.
  const hx = x + facing * 26, hy = y - 42 - bob;
  g.fillStyle = '#f2a24b';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(hx + s * 11, hy - 8); g.lineTo(hx + s * 14, hy - 24);
    g.lineTo(hx + s * 2, hy - 14); g.closePath(); g.fill();
    g.fillStyle = '#ef7aa0';
    g.beginPath();
    g.moveTo(hx + s * 9, hy - 11); g.lineTo(hx + s * 11, hy - 19);
    g.lineTo(hx + s * 4, hy - 13); g.closePath(); g.fill();
    g.fillStyle = '#f2a24b';
  }
  g.beginPath(); g.arc(hx, hy, 15, 0, 7); g.fill();
  g.fillStyle = '#fff1dc';
  g.beginPath(); g.ellipse(hx + facing * 3, hy + 6, 9, 7, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(180,100,30,0.8)'; g.lineWidth = 2.6;
  for (const dx of [-6, 0, 6]) {
    g.beginPath(); g.moveTo(hx + dx, hy - 14); g.lineTo(hx + dx, hy - 8); g.stroke();
  }
  const happy = miso.bubble.includes('♥');
  g.strokeStyle = '#22303f'; g.lineWidth = 2.2; g.lineCap = 'round';
  for (const s of [-1, 1]) {
    if (happy) { // closed, contented eyes while being petted
      g.beginPath(); g.arc(hx + facing * 3 + s * 6, hy - 1, 3.4, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    } else {
      g.fillStyle = '#22303f';
      g.beginPath(); g.arc(hx + facing * 3 + s * 6, hy - 2, 2.3, 0, 7); g.fill();
    }
  }
  g.fillStyle = '#ef7aa0';
  g.beginPath(); g.ellipse(hx + facing * 4, hy + 3, 2.6, 1.9, 0, 0, 7); g.fill();
  g.strokeStyle = 'rgba(34,48,63,0.55)'; g.lineWidth = 1.5;
  for (const s of [-1, 1]) {
    for (const dy of [-1, 3]) {
      g.beginPath();
      g.moveTo(hx + facing * 8, hy + 3 + dy * 0.4);
      g.lineTo(hx + facing * 8 + s * 13, hy + 1 + dy);
      g.stroke();
    }
  }
  // Red collar with a gold bell, so she reads as somebody's cat.
  g.strokeStyle = '#e63946'; g.lineWidth = 5;
  g.beginPath(); g.arc(hx - facing * 6, hy + 12, 10, 0.25, Math.PI - 0.4); g.stroke();
  g.fillStyle = '#ffd166';
  g.beginPath(); g.arc(hx - facing * 2, hy + 21, 4.2, 0, 7); g.fill();
  // Name plate, and the sense bubble when she smells something.
  g.font = `bold 13.5px ${FONT}`; g.textAlign = 'center';
  const label = '🐱 Miso';
  const w = g.measureText(label).width + 15;
  g.fillStyle = 'rgba(24,34,48,0.72)';
  g.beginPath(); g.roundRect(x - w / 2, y - 92 - bob, w, 21, 10.5); g.fill();
  g.fillStyle = '#fff6e3'; g.fillText(label, x, y - 77.5 - bob);
  if (miso.bubble) {
    const bounce = Math.abs(Math.sin(time * 6)) * 4;
    g.font = `bold 19px ${FONT}`;
    const bw = g.measureText(miso.bubble).width + 26;
    const bx = hx + facing * 8, by = hy - 58 - bounce;
    g.fillStyle = 'rgba(255,246,227,0.96)';
    g.strokeStyle = '#e8913a'; g.lineWidth = 2.6;
    g.beginPath(); g.roundRect(bx - bw / 2, by - 24, bw, 34, 16); g.fill(); g.stroke();
    g.beginPath();
    g.moveTo(bx - 6, by + 8); g.lineTo(bx + 2, by + 22); g.lineTo(bx + 10, by + 8);
    g.closePath(); g.fill();
    g.fillStyle = '#c0392b';
    g.fillText(miso.bubble, bx, by);
  }
  // Hearts from a good petting, drifting up.
  for (const h of miso.hearts) {
    g.globalAlpha = clamp(h.life, 0, 1);
    g.font = '17px serif'; g.textAlign = 'center';
    g.fillText('💗', h.x, h.y);
  }
  g.globalAlpha = 1;
}

/** A buried cache: a quiet mound, a gold ? once Miso has the scent, an open chest once dug. */
function drawTreasure(g, treasure, state, time) {
  const { x, y } = treasure;
  const dug = state.treasuresDug.includes(treasure.id);
  const clued = state.treasureClues.includes(treasure.id);
  shadow(g, x, y + 8, 34, 11);
  if (dug) {
    g.fillStyle = '#6b4a2f';
    g.beginPath(); g.ellipse(x, y + 4, 34, 14, 0, 0, 7); g.fill();
    g.fillStyle = '#4a3220';
    g.beginPath(); g.ellipse(x, y + 2, 24, 10, 0, 0, 7); g.fill();
    // The empty chest, lid thrown back, a few coins left shining.
    g.fillStyle = '#8a5a33'; g.fillRect(x - 21, y - 16, 42, 20);
    g.fillStyle = '#a9744f';
    g.save(); g.translate(x - 21, y - 16); g.rotate(-0.85); g.fillRect(0, -13, 42, 13); g.restore();
    g.fillStyle = '#ffd166';
    for (const dx of [-12, -3, 7, 14]) {
      g.beginPath(); g.arc(x + dx, y - 15 + (dx % 3), 3.6, 0, 7); g.fill();
    }
    g.strokeStyle = '#5d3d22'; g.lineWidth = 3;
    g.strokeRect(x - 21, y - 16, 42, 20);
    return;
  }
  g.fillStyle = '#9a7448';
  g.beginPath(); g.ellipse(x, y + 2, 36, 16, 0, 0, 7); g.fill();
  g.fillStyle = '#b08a58';
  g.beginPath(); g.ellipse(x, y - 4, 27, 13, 0, 0, 7); g.fill();
  g.fillStyle = 'rgba(90,60,35,0.5)';
  for (const [dx, dy] of [[-16, 0], [4, -8], [16, 2], [-4, 5]]) {
    g.beginPath(); g.arc(x + dx, y + dy, 3.2, 0, 7); g.fill();
  }
  // A small red X marks the spot for anyone who looks closely.
  g.strokeStyle = 'rgba(192,57,43,0.85)'; g.lineWidth = 3.4; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - 8, y - 12); g.lineTo(x + 8, y + 2);
  g.moveTo(x + 8, y - 12); g.lineTo(x - 8, y + 2);
  g.stroke();
  if (clued) {
    const bob = Math.sin(time * 3.4 + x * 0.01) * 5;
    const glow = g.createRadialGradient(x, y - 44 + bob, 3, x, y - 44 + bob, 40);
    glow.addColorStop(0, 'rgba(255,207,92,0.75)'); glow.addColorStop(1, 'rgba(255,207,92,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x, y - 44 + bob, 40, 0, 7); g.fill();
    g.font = `bold 34px ${FONT}`; g.textAlign = 'center';
    g.strokeStyle = 'rgba(34,48,63,0.9)'; g.lineWidth = 6;
    g.strokeText('?', x, y - 32 + bob);
    g.fillStyle = '#ffcf5c'; g.fillText('?', x, y - 32 + bob);
    for (let i = 0; i < 4; i += 1) {
      const a = time * 2.2 + i * 1.7;
      g.fillStyle = 'rgba(255,243,196,0.95)';
      g.beginPath();
      g.arc(x + Math.cos(a) * 30, y - 14 + Math.sin(a) * 9, 2.6, 0, 7); g.fill();
    }
  }
}

/** The time-trial start: chequered flags, bunting and a painted sign. */
function drawRaceFlags(g, state, time) {
  const { x, y } = RACE_START;
  shadow(g, x, y + 10, 96, 20);
  for (const s of [-1, 1]) {
    const px = x + s * 88;
    g.strokeStyle = '#4a3a2a'; g.lineWidth = 7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(px, y + 8); g.lineTo(px, y - 152); g.stroke();
    // Chequered flag, rippling.
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 4; col += 1) {
        const wave = Math.sin(time * 6 + col * 0.9 + s) * 3 * (col / 3);
        g.fillStyle = (row + col) % 2 ? '#22303f' : '#fff6e3';
        g.fillRect(px + (s > 0 ? col * 13 : -(col + 1) * 13),
          y - 152 + row * 13 + wave, 13, 13);
      }
    }
    const glow = g.createRadialGradient(px, y - 96, 2, px, y - 96, 42);
    glow.addColorStop(0, 'rgba(255,196,92,0.5)'); glow.addColorStop(1, 'rgba(255,196,92,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(px, y - 96, 42, 0, 7); g.fill();
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(px, y - 96 + Math.sin(time * 2.6 + s) * 2, 9, 11.5, 0, 0, 7); g.fill();
  }
  // Bunting strung between the poles.
  g.strokeStyle = 'rgba(60,44,30,0.85)'; g.lineWidth = 2.6;
  g.beginPath();
  g.moveTo(x - 88, y - 148);
  g.quadraticCurveTo(x, y - 104, x + 88, y - 148);
  g.stroke();
  for (let i = 1; i < 10; i += 1) {
    const t = i / 10, u = 1 - t;
    const bx = u * u * (x - 88) + 2 * u * t * x + t * t * (x + 88);
    const by = u * u * (y - 148) + 2 * u * t * (y - 104) + t * t * (y - 148);
    g.fillStyle = LANTERN_COLOURS[i % LANTERN_COLOURS.length];
    g.beginPath();
    g.moveTo(bx - 10, by); g.lineTo(bx + 10, by);
    g.lineTo(bx, by + 19 + Math.sin(time * 5 + i) * 2.4);
    g.closePath(); g.fill();
  }
  // The painted sign every racer reads before pressing E.
  g.font = `bold 19px ${FONT}`; g.textAlign = 'center';
  const sign = state.race ? '🏁 TIME TRIAL — GO!' : '🏁 Cart Time Trial · E';
  const w = g.measureText(sign).width + 34;
  g.fillStyle = 'rgba(24,34,48,0.88)';
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 2.4;
  g.beginPath(); g.roundRect(x - w / 2, y - 108, w, 38, 12); g.fill(); g.stroke();
  g.fillStyle = '#ffcf5c'; g.fillText(sign, x, y - 83);
  // Chequered start line painted on the road.
  for (let i = 0; i < 8; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      g.fillStyle = (i + j) % 2 ? 'rgba(34,48,63,0.8)' : 'rgba(255,246,227,0.85)';
      g.fillRect(x - 80 + i * 20, y - 6 + j * 14, 20, 14);
    }
  }
}

/**
 * The festival notice board east of the plaza: a roofed wooden board with
 * the six commissions pinned to it — done notes get a green tick, the next
 * one glows, and a painted sign tells every passer-by to press E.
 */
function drawNoticeBoard(g, state, time, darkness) {
  const { x, y } = NOTICE_BOARD;
  shadow(g, x, y + 10, 74, 16);
  // Posts and the board itself.
  g.fillStyle = '#6b4a2f';
  g.fillRect(x - 58, y - 88, 11, 96);
  g.fillRect(x + 47, y - 88, 11, 96);
  g.fillStyle = '#8a5a33';
  g.beginPath(); g.roundRect(x - 72, y - 118, 144, 92, 8); g.fill();
  g.strokeStyle = '#5d3d22'; g.lineWidth = 4;
  g.beginPath(); g.roundRect(x - 72, y - 118, 144, 92, 8); g.stroke();
  // Plank lines.
  g.strokeStyle = 'rgba(93,61,34,0.5)'; g.lineWidth = 2;
  for (const dy of [-88, -58]) {
    g.beginPath(); g.moveTo(x - 68, y + dy); g.lineTo(x + 68, y + dy); g.stroke();
  }
  // Little roof with two paper lanterns swinging under it.
  g.fillStyle = '#c0392b';
  g.beginPath();
  g.moveTo(x - 84, y - 114); g.lineTo(x, y - 152); g.lineTo(x + 84, y - 114);
  g.lineTo(x + 72, y - 104); g.lineTo(x, y - 136); g.lineTo(x - 72, y - 104);
  g.closePath(); g.fill();
  for (const s of [-1, 1]) {
    const lx = x + s * 66, ly = y - 96 + Math.sin(time * 2.4 + s) * 2;
    const glow = g.createRadialGradient(lx, ly, 2, lx, ly, 36);
    glow.addColorStop(0, `rgba(255,190,90,${0.35 + darkness * 0.55})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(lx, ly, 36, 0, 7); g.fill();
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(lx, ly, 8, 10, 0, 0, 7); g.fill();
  }
  // The six pinned notes: two rows of three, each with its commission icon.
  const nextId = COMMISSIONS.find((c) => !state.commissionsDone.includes(c.id))?.id;
  COMMISSIONS.forEach((commission, i) => {
    const nx = x - 46 + (i % 3) * 46;
    const ny = y - 96 + Math.floor(i / 3) * 42;
    const done = state.commissionsDone.includes(commission.id);
    const isNext = commission.id === nextId && !state.activeCommission;
    const isActive = state.activeCommission?.id === commission.id;
    if (isNext || isActive) {
      const pulse = 0.55 + Math.sin(time * 3.6) * 0.25;
      const glow = g.createRadialGradient(nx, ny + 14, 3, nx, ny + 14, 34);
      glow.addColorStop(0, `rgba(255,207,92,${pulse})`);
      glow.addColorStop(1, 'rgba(255,207,92,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(nx, ny + 14, 34, 0, 7); g.fill();
    }
    g.save();
    g.translate(nx, ny + 14); g.rotate((i % 2 ? 1 : -1) * 0.045);
    g.fillStyle = done ? '#dff3e2' : '#fff6e3';
    g.strokeStyle = isActive ? '#ffbe2e' : 'rgba(93,61,34,0.6)';
    g.lineWidth = isActive ? 3 : 1.6;
    g.beginPath(); g.roundRect(-17, -14, 34, 30, 3); g.fill(); g.stroke();
    // Scribbled lines under the icon, and a red pin at the top.
    g.strokeStyle = 'rgba(34,48,63,0.45)'; g.lineWidth = 1.8;
    for (const dy of [8, 12.5]) {
      g.beginPath(); g.moveTo(-11, dy); g.lineTo(11, dy); g.stroke();
    }
    g.fillStyle = '#e63946';
    g.beginPath(); g.arc(0, -13, 3.6, 0, 7); g.fill();
    g.restore();
    g.font = '17px serif'; g.textAlign = 'center';
    g.fillText(done ? '✅' : commission.icon, nx, ny + 12);
  });
  // The painted sign, sized to its text like the race sign.
  const allDone = state.commissionsDone.length >= COMMISSIONS.length;
  const sign = allDone ? '🎆 Fireworks · E'
    : state.activeCommission ? '📌 Under way…'
    : '📌 Notice Board · E';
  g.font = `bold 17.5px ${FONT}`; g.textAlign = 'center';
  const w = g.measureText(sign).width + 32;
  g.fillStyle = 'rgba(24,34,48,0.88)';
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 2.4;
  g.beginPath(); g.roundRect(x - w / 2, y - 196, w, 36, 12); g.fill(); g.stroke();
  g.fillStyle = '#ffcf5c'; g.fillText(sign, x, y - 172);
}

/**
 * The derby trophy board on Firefly Harbour dock: a roofed scoreboard with
 * a golden cup, the medal thresholds chalked under it and the keeper's best
 * score pinned at the top — the tournament's front door.
 */
function drawDerbyBoard(g, state, time, darkness) {
  const { x, y } = DERBY_BOARD;
  shadow(g, x, y + 10, 78, 16);
  g.fillStyle = '#6b4a2f';
  g.fillRect(x - 62, y - 92, 11, 100);
  g.fillRect(x + 51, y - 92, 11, 100);
  g.fillStyle = '#2f4858';
  g.beginPath(); g.roundRect(x - 76, y - 126, 152, 100, 8); g.fill();
  g.strokeStyle = '#ffcf5c'; g.lineWidth = 3.4;
  g.beginPath(); g.roundRect(x - 76, y - 126, 152, 100, 8); g.stroke();
  // Chalk lines for the standings.
  g.strokeStyle = 'rgba(255,246,227,0.35)'; g.lineWidth = 2;
  for (const dy of [-64, -42, -20]) {
    g.beginPath(); g.moveTo(x - 64, y + dy); g.lineTo(x + 64, y + dy); g.stroke();
  }
  // Little roof with two paper lanterns swinging under it.
  g.fillStyle = '#2a9d8f';
  g.beginPath();
  g.moveTo(x - 88, y - 122); g.lineTo(x, y - 160); g.lineTo(x + 88, y - 122);
  g.lineTo(x + 76, y - 112); g.lineTo(x, y - 144); g.lineTo(x - 76, y - 112);
  g.closePath(); g.fill();
  for (const s of [-1, 1]) {
    const lx = x + s * 70, ly = y - 104 + Math.sin(time * 2.4 + s) * 2;
    const glow = g.createRadialGradient(lx, ly, 2, lx, ly, 36);
    glow.addColorStop(0, `rgba(255,190,90,${0.35 + darkness * 0.55})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(lx, ly, 36, 0, 7); g.fill();
    g.fillStyle = '#ffb347';
    g.beginPath(); g.ellipse(lx, ly, 8, 10, 0, 0, 7); g.fill();
  }
  // The golden cup, bobbing gently over the chalk.
  const bob = Math.sin(time * 2.8) * 3;
  const glow = g.createRadialGradient(x, y - 92 + bob, 3, x, y - 92 + bob, 44);
  glow.addColorStop(0, 'rgba(255,207,92,0.65)'); glow.addColorStop(1, 'rgba(255,207,92,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(x, y - 92 + bob, 44, 0, 7); g.fill();
  g.font = '40px serif'; g.textAlign = 'center';
  g.fillText('🏆', x, y - 78 + bob);
  // Medal thresholds and the keeper's best, chalked on the board.
  g.font = `bold 15.5px ${FONT}`;
  g.fillStyle = '#fff6e3';
  g.fillText('🥇 850   🥈 600   🥉 350', x, y - 48);
  g.font = `bold 15px ${FONT}`;
  g.fillStyle = '#ffcf5c';
  g.fillText(state.derby
    ? `You ${state.derby.score} pts · ${formatDerbyTime(state.derby.timeLeft)} left`
    : state.derbyBest != null
      ? `Best ${state.derbyBest} pts · wins ${state.derbyWins}`
      : 'Beat Pip, June & Rosa!', x, y - 26);
  g.font = `13.5px ${FONT}`;
  g.fillStyle = 'rgba(255,246,227,0.85)';
  g.fillText('90 seconds · any bank · rain ×1.5', x, y - 6);
  // The painted sign, sized to its text like the other boards.
  const sign = state.derby ? '🏆 DERBY — GO!' : '🏆 Fishing Derby · E';
  g.font = `bold 17.5px ${FONT}`;
  const w = g.measureText(sign).width + 32;
  g.fillStyle = 'rgba(24,34,48,0.88)';
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 2.4;
  g.beginPath(); g.roundRect(x - w / 2, y - 204, w, 36, 12); g.fill(); g.stroke();
  g.fillStyle = '#ffcf5c'; g.fillText(sign, x, y - 180);
}

/**
 * The Lantern Workshop bench south-east of the plaza: a roofed workbench
 * with an anvil, hanging tools and a row of lanterns — one lit for every
 * upgrade already crafted, so the bench itself shows your progress.
 */
function drawWorkshopBench(g, state, time, darkness) {
  const { x, y } = WORKSHOP;
  shadow(g, x, y + 12, 92, 18);
  // Posts and a shingled roof.
  g.fillStyle = '#6b4a2f';
  g.fillRect(x - 78, y - 108, 11, 116);
  g.fillRect(x + 67, y - 108, 11, 116);
  g.fillStyle = '#2a9d8f';
  g.beginPath();
  g.moveTo(x - 98, y - 104); g.lineTo(x, y - 148); g.lineTo(x + 98, y - 104);
  g.lineTo(x + 84, y - 94); g.lineTo(x, y - 132); g.lineTo(x - 84, y - 94);
  g.closePath(); g.fill();
  g.strokeStyle = 'rgba(20,80,74,0.55)'; g.lineWidth = 2.4;
  for (const t of [0.3, 0.55, 0.8]) {
    g.beginPath();
    g.moveTo(x - 98 + 98 * t, y - 104 - 44 * t + 44 * t * t);
    g.lineTo(x + 98 - 98 * t, y - 104 - 44 * t + 44 * t * t);
    g.stroke();
  }
  // Back wall with hanging tools.
  g.fillStyle = '#8a5a33';
  g.beginPath(); g.roundRect(x - 72, y - 104, 144, 78, 6); g.fill();
  g.strokeStyle = '#5d3d22'; g.lineWidth = 3.4;
  g.beginPath(); g.roundRect(x - 72, y - 104, 144, 78, 6); g.stroke();
  g.font = '21px serif'; g.textAlign = 'center';
  ['🔨', '🪚', '🔧', '✂️'].forEach((tool, i) => {
    g.fillText(tool, x - 48 + i * 32, y - 74 + Math.sin(time * 2 + i * 1.7) * 1.6);
  });
  // Six little lanterns on the wall: lit gold once their upgrade is crafted.
  PERMANENT_CRAFTS.forEach((craft, i) => {
    const lx = x - 52 + i * 21, ly = y - 42;
    const lit = hasCraft(state, craft.id);
    if (lit) {
      const glow = g.createRadialGradient(lx, ly, 2, lx, ly, 26);
      glow.addColorStop(0, 'rgba(255,196,92,0.75)');
      glow.addColorStop(1, 'rgba(255,196,92,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(lx, ly, 26, 0, 7); g.fill();
    }
    g.fillStyle = lit ? '#ffb347' : 'rgba(70,58,48,0.85)';
    g.beginPath(); g.ellipse(lx, ly, 6.5, 8.5, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(90,50,30,0.7)'; g.lineWidth = 1.4;
    g.beginPath(); g.ellipse(lx, ly, 3.2, 8.5, 0, 0, 7); g.stroke();
  });
  // The bench top, anvil and a half-built lantern glowing on it.
  g.fillStyle = '#a06a3b';
  g.beginPath(); g.roundRect(x - 86, y - 26, 172, 15, 5); g.fill();
  g.fillStyle = '#6b4a2f';
  g.fillRect(x - 78, y - 12, 12, 22);
  g.fillRect(x + 66, y - 12, 12, 22);
  g.fillStyle = '#46586a';
  g.beginPath();
  g.moveTo(x - 52, y - 26); g.lineTo(x - 18, y - 26); g.lineTo(x - 26, y - 38);
  g.lineTo(x - 62, y - 40); g.lineTo(x - 56, y - 33); g.closePath(); g.fill();
  g.fillRect(x - 44, y - 26, 14, 6);
  const bob = Math.sin(time * 2.6) * 2;
  const glow = g.createRadialGradient(x + 38, y - 44 + bob, 3, x + 38, y - 44 + bob, 42);
  glow.addColorStop(0, `rgba(255,190,90,${0.5 + darkness * 0.45})`);
  glow.addColorStop(1, 'rgba(255,190,90,0)');
  g.fillStyle = glow; g.beginPath(); g.arc(x + 38, y - 44 + bob, 42, 0, 7); g.fill();
  g.font = '30px serif';
  g.fillText('🏮', x + 38, y - 32 + bob);
  // Sparkles off the anvil now and then, so the bench feels worked at.
  for (let i = 0; i < 3; i += 1) {
    const phase = (time * 0.7 + i / 3) % 1;
    g.fillStyle = `rgba(255,220,120,${(1 - phase) * 0.9})`;
    g.beginPath();
    g.arc(x - 38 + Math.sin(i * 2.4) * 16 * phase, y - 42 - phase * 26, 2.2, 0, 7);
    g.fill();
  }
  // The painted sign, sized to its text like the other boards.
  const owned = craftsOwned(state);
  const sign = owned >= 6 ? '🔨 Workshop · all crafted!'
    : `🔨 Lantern Workshop · E (${owned}/6)`;
  g.font = `bold 17.5px ${FONT}`;
  const w = g.measureText(sign).width + 32;
  g.fillStyle = 'rgba(24,34,48,0.88)';
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 2.4;
  g.beginPath(); g.roundRect(x - w / 2, y - 196, w, 36, 12); g.fill(); g.stroke();
  g.fillStyle = '#ffcf5c'; g.fillText(sign, x, y - 172);
}

/** The Keeper's Garden south-west of the plaza, ground layer: six tilled
 * beds inside a low fence, crops that visibly sprout, leaf out and glow
 * ripe — the bed itself is the progress bar. Beds and fence are flat
 * ground, so they draw before the depth-sorted props: a keeper standing
 * in the garden's north half walks over the soil instead of being hidden
 * behind the whole plot (the garden used to sort by its south fence). */
function drawGardenGround(g, state, time) {
  const plots = state.gardenPlots || [];
  // Fence around the beds, with a gap on the plaza side.
  g.strokeStyle = '#8a623d'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(312, 1796); g.lineTo(688, 1796); g.lineTo(688, 2018);
  g.lineTo(312, 2018); g.closePath(); g.stroke();
  g.fillStyle = '#7c5233';
  for (let x = 312; x <= 688; x += 47) { g.fillRect(x - 4, 1778, 8, 30); g.fillRect(x - 4, 2000, 8, 30); }
  for (let y = 1843; y <= 1971; y += 47) { g.fillRect(308, y - 4, 8, 30); g.fillRect(684, y - 4, 8, 30); }
  PLOTS.forEach((bed, i) => {
    const plot = plots[i] || { crop: null, growth: 0 };
    const crop = cropById(plot.crop);
    const stage = plotStage(plot);
    shadow(g, bed.x, bed.y + 30, 52, 10);
    // Tilled soil: darker when watered, furrows either way.
    g.fillStyle = plot.watered && crop ? '#5d3d22' : '#8a623d';
    g.beginPath(); g.roundRect(bed.x - 50, bed.y - 34, 100, 68, 10); g.fill();
    g.strokeStyle = 'rgba(60,38,20,0.65)'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(bed.x - 50, bed.y - 34, 100, 68, 10); g.stroke();
    g.strokeStyle = 'rgba(60,38,20,0.45)'; g.lineWidth = 3;
    for (const dy of [-18, 0, 18]) {
      g.beginPath(); g.moveTo(bed.x - 42, bed.y + dy);
      g.lineTo(bed.x + 42, bed.y + dy); g.stroke();
    }
    if (!crop) {
      g.font = '19px serif'; g.textAlign = 'center';
      g.globalAlpha = 0.75 + Math.sin(time * 2.4 + i) * 0.2;
      g.fillText('🌱', bed.x, bed.y + 7);
      g.globalAlpha = 1;
      return;
    }
    // Five plants per bed, sized by growth.
    const spots = [[-30, -14], [0, -18], [30, -14], [-16, 12], [16, 12]];
    spots.forEach(([dx, dy], j) => {
      const px = bed.x + dx, py = bed.y + dy;
      const sway = Math.sin(time * 2.2 + i * 1.7 + j) * 2;
      if (stage === 1) {
        g.strokeStyle = '#3e9e57'; g.lineWidth = 3;
        g.beginPath(); g.moveTo(px, py + 6);
        g.quadraticCurveTo(px + sway, py - 6, px + sway, py - 12); g.stroke();
        g.fillStyle = '#57b96e';
        g.beginPath(); g.ellipse(px - 6 + sway, py - 12, 7, 4, -0.6, 0, 7); g.fill();
        g.beginPath(); g.ellipse(px + 6 + sway, py - 14, 7, 4, 0.6, 0, 7); g.fill();
      } else {
        g.fillStyle = stage === 3 ? '#2e9e63' : '#3e9e57';
        g.beginPath(); g.arc(px + sway * 0.4, py - 8, stage === 3 ? 15 : 12, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,246,227,0.25)';
        g.beginPath(); g.arc(px - 5, py - 13, 6, 0, 7); g.fill();
        if (stage === 3) {
          g.font = '24px serif'; g.textAlign = 'center';
          g.fillText(crop.icon, px, py - 2 + Math.sin(time * 3 + j) * 1.6);
        } else if (plot.growth > 0.66) {
          g.fillStyle = crop.colour;
          g.beginPath(); g.arc(px, py - 6, 5, 0, 7); g.fill();
        }
      }
    });
    if (plot.watered && stage < 3) {
      g.font = '15px serif'; g.textAlign = 'center';
      g.fillText('💧', bed.x + 40, bed.y - 24 + Math.sin(time * 3 + i) * 2);
    }
    if (stage === 3) {
      const pulse = 0.5 + Math.sin(time * 3.6 + i) * 0.22;
      const glow = g.createRadialGradient(bed.x, bed.y - 12, 4, bed.x, bed.y - 12, 62);
      glow.addColorStop(0, `rgba(255,207,92,${pulse})`);
      glow.addColorStop(1, 'rgba(255,207,92,0)');
      g.fillStyle = glow; g.beginPath(); g.arc(bed.x, bed.y - 12, 62, 0, 7); g.fill();
      g.font = '20px serif'; g.textAlign = 'center';
      g.fillText('✨', bed.x, bed.y - 52 + Math.sin(time * 3.2 + i) * 3);
    } else {
      // Growth pips under the bed.
      for (let k = 0; k < 4; k += 1) {
        g.fillStyle = plot.growth >= (k + 1) / 4 ? '#ffcf5c' : 'rgba(24,34,48,0.45)';
        g.beginPath(); g.arc(bed.x - 21 + k * 14, bed.y + 44, 4, 0, 7); g.fill();
      }
    }
  });
}

/** The garden's standing props — sunflower sign and gate sunflowers —
 * depth-sorted with everything else, so they still occlude (and are
 * occluded) like the other boards. */
function drawGardenSign(g, state, time) {
  // Sunflower sign at the gate, sized to its text like the other boards.
  const ripe = ripeCount(state);
  const sign = ripe ? `🌻 Garden · ${ripe} ripe! E` : "🌻 Keeper's Garden · E plant · R seed";
  g.fillStyle = '#6b4a2f';
  g.fillRect(GARDEN_SIGN.x - 5, GARDEN_SIGN.y - 6, 10, 44);
  g.font = `bold 17.5px ${FONT}`; g.textAlign = 'center';
  const w = g.measureText(sign).width + 32;
  g.fillStyle = 'rgba(24,34,48,0.88)';
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 2.4;
  g.beginPath(); g.roundRect(GARDEN_SIGN.x - w / 2, GARDEN_SIGN.y - 44, w, 36, 12);
  g.fill(); g.stroke();
  g.fillStyle = '#ffcf5c'; g.fillText(sign, GARDEN_SIGN.x, GARDEN_SIGN.y - 20);
  // Two sunflowers flanking the gate, taller after dark lanterns aside.
  for (const sx of [GARDEN.x - 196, GARDEN.x + 196]) {
    g.strokeStyle = '#3e9e57'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(sx, 1818);
    g.quadraticCurveTo(sx + Math.sin(time * 1.8 + sx) * 4, 1760, sx, 1732); g.stroke();
    g.font = '34px serif'; g.textAlign = 'center';
    g.fillText('🌻', sx, 1744);
  }
}

/**
 * A waystone lantern: two weathered stone pillars and a lintel around a
 * floating lantern orb, over a ring of rune stones. Unlit, the orb sleeps
 * grey and the runes are dark; lit, the orb burns gold, the runes turn
 * slowly and a pillar of light rises over the landmark — a door standing
 * open to every other lit waystone in the vale.
 */
function drawWaystone(g, stone, state, time, darkness) {
  const { x, y } = stone;
  const lit = isWaystoneLit(state, stone.id);
  shadow(g, x, y + 16, 86, 17);
  // The rune ring on the ground, turning once the stone is lit.
  g.save(); g.translate(x, y + 10); g.scale(1, 0.42);
  g.strokeStyle = lit ? 'rgba(255,207,92,0.85)' : 'rgba(90,100,110,0.55)';
  g.lineWidth = 4;
  g.beginPath(); g.arc(0, 0, 74, 0, 7); g.stroke();
  const spin = lit ? time * 0.35 : 0;
  for (let i = 0; i < 8; i += 1) {
    const a = spin + (i / 8) * Math.PI * 2;
    g.fillStyle = lit ? '#ffcf5c' : 'rgba(120,130,140,0.8)';
    g.beginPath();
    g.arc(Math.cos(a) * 74, Math.sin(a) * 74, lit ? 6 : 4.5, 0, 7); g.fill();
  }
  g.restore();
  // Stone pillars and lintel, mossy grey with carved bands.
  for (const s of [-1, 1]) {
    g.fillStyle = '#8d99a6';
    g.beginPath(); g.roundRect(x + s * 52 - 13, y - 118, 26, 132, 7); g.fill();
    g.strokeStyle = 'rgba(50,62,74,0.65)'; g.lineWidth = 3;
    g.beginPath(); g.roundRect(x + s * 52 - 13, y - 118, 26, 132, 7); g.stroke();
    g.strokeStyle = lit ? 'rgba(255,207,92,0.8)' : 'rgba(70,84,96,0.7)';
    g.lineWidth = 3.4;
    for (const dy of [-92, -58, -24]) {
      g.beginPath();
      g.moveTo(x + s * 52 - 9, y + dy); g.lineTo(x + s * 52 + 9, y + dy);
      g.stroke();
    }
    g.fillStyle = 'rgba(90,150,90,0.5)';
    g.beginPath(); g.ellipse(x + s * 52, y - 112, 15, 7, 0, 0, 7); g.fill();
  }
  g.fillStyle = '#7c8a98';
  g.beginPath(); g.roundRect(x - 76, y - 146, 152, 30, 9); g.fill();
  g.strokeStyle = 'rgba(50,62,74,0.65)'; g.lineWidth = 3;
  g.beginPath(); g.roundRect(x - 76, y - 146, 152, 30, 9); g.stroke();
  g.fillStyle = 'rgba(90,150,90,0.45)';
  g.beginPath(); g.ellipse(x - 30, y - 144, 34, 8, 0, 0, 7); g.fill();
  // The pillar of light over a lit stone, seen across the valley.
  if (lit) {
    const beam = g.createLinearGradient(x, y - 330, x, y - 60);
    beam.addColorStop(0, 'rgba(255,220,130,0)');
    beam.addColorStop(1, `rgba(255,210,110,${0.5 + darkness * 0.3})`);
    g.fillStyle = beam;
    g.beginPath();
    g.moveTo(x - 13, y - 62); g.lineTo(x - 30, y - 330);
    g.lineTo(x + 30, y - 330); g.lineTo(x + 13, y - 62);
    g.closePath(); g.fill();
  }
  // The floating lantern orb between the pillars.
  const bob = Math.sin(time * 2.1 + x * 0.01) * (lit ? 5 : 1.5);
  const oy = y - 66 + bob;
  if (lit) {
    const glow = g.createRadialGradient(x, oy, 3, x, oy, 78);
    glow.addColorStop(0, `rgba(255,210,110,${0.75 + darkness * 0.25})`);
    glow.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x, oy, 78, 0, 7); g.fill();
    // Sparks spiralling up the beam.
    for (let i = 0; i < 5; i += 1) {
      const phase = (time * 0.4 + i / 5 + x * 0.001) % 1;
      g.fillStyle = `rgba(255,230,160,${(1 - phase) * 0.95})`;
      g.beginPath();
      g.arc(x + Math.sin(phase * 9 + i * 2.2) * 20, oy - phase * 150,
        2.8, 0, 7);
      g.fill();
    }
  }
  g.font = '44px serif'; g.textAlign = 'center';
  g.globalAlpha = lit ? 1 : 0.45;
  g.fillText('🏮', x, oy + 15);
  g.globalAlpha = 1;
  if (!lit) {
    g.font = '20px serif';
    g.fillText('💤', x + 30, oy - 22 + Math.sin(time * 1.6) * 3);
  }
  // The painted sign, sized to its text like the other boards.
  const sign = lit
    ? `🌀 Waystone · E travel (${waystonesLitCount(state)}/8)`
    : '🌀 Waystone · E light it';
  g.font = `bold 17.5px ${FONT}`;
  const w = g.measureText(sign).width + 32;
  g.fillStyle = 'rgba(24,34,48,0.88)';
  g.strokeStyle = lit ? COLOURS.panelEdge : 'rgba(160,175,190,0.6)';
  g.lineWidth = 2.4;
  g.beginPath(); g.roundRect(x - w / 2, y - 208, w, 36, 12); g.fill(); g.stroke();
  g.fillStyle = lit ? '#ffcf5c' : '#c8d4de'; g.fillText(sign, x, y - 184);
}

/** Firework sparks over the rooftops: bright heads with short falling trails.
 * Drawn after the sky wash (like the night glows), or the night overlay
 * would dim them to nothing — they are light in the sky, not ground. */
function drawFireworks(g, view, state, time) {
  if (!state.fireworks?.length) return;
  g.save();
  g.translate(view.width / 2, view.height / 2);
  g.scale(view.zoom, view.zoom);
  g.translate(-view.camX, -view.camY);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round';
  for (const p of state.fireworks) {
    const alpha = clamp(p.life / p.maxLife, 0, 1);
    const twinkle = 0.75 + 0.25 * Math.sin(time * 22 + p.x * 0.7 + p.y);
    g.strokeStyle = p.colour;
    g.globalAlpha = alpha * twinkle * 0.85;
    g.lineWidth = p.size;
    g.beginPath();
    g.moveTo(p.x - p.vx * 0.09, p.y - p.vy * 0.09);
    g.lineTo(p.x, p.y);
    g.stroke();
    g.globalAlpha = alpha;
    g.fillStyle = '#fff6e3';
    g.beginPath(); g.arc(p.x, p.y, p.size * 0.62, 0, 7); g.fill();
  }
  g.restore();
  g.globalAlpha = 1;
}

/** Checkpoint pillars of light: gold for next, teal ahead, green once passed. */
function drawRaceCheckpoints(g, state, time, view) {
  const race = state.race;
  RACE_CHECKPOINTS.forEach((cp, i) => {
    if (cp.x < view.left || cp.x > view.right || cp.y < view.top || cp.y > view.bottom) return;
    const isNext = race && race.next === i;
    const passed = race && i < race.next;
    const colour = isNext ? '255,207,92' : passed ? '90,220,150' : '80,200,210';
    const height = isNext ? 340 : 210;
    const alpha = race ? (isNext ? 0.5 : passed ? 0.16 : 0.26) : 0.13;
    const grad = g.createLinearGradient(0, cp.y - height, 0, cp.y + 16);
    grad.addColorStop(0, `rgba(${colour},0)`);
    grad.addColorStop(1, `rgba(${colour},${alpha})`);
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(cp.x - 30, cp.y + 16); g.lineTo(cp.x - 15, cp.y - height);
    g.lineTo(cp.x + 15, cp.y - height); g.lineTo(cp.x + 30, cp.y + 16);
    g.closePath(); g.fill();
    const pulse = 1 + Math.sin(time * 3.6 + i) * 0.07;
    g.strokeStyle = `rgba(${colour},${race ? 0.95 : 0.55})`;
    g.lineWidth = isNext ? 6 : 4;
    g.beginPath(); g.ellipse(cp.x, cp.y + 8, 62 * pulse, 24 * pulse, 0, 0, 7); g.stroke();
    g.beginPath(); g.ellipse(cp.x, cp.y + 8, 38 * pulse, 15 * pulse, 0, 0, 7); g.stroke();
    // Numbered badge at the pillar's crown.
    const by = cp.y - height - 8 + Math.sin(time * 2.6 + i * 1.3) * 4;
    g.fillStyle = passed ? '#2e9e63' : isNext ? '#ffbe2e' : 'rgba(24,34,48,0.85)';
    g.strokeStyle = '#fff6e3'; g.lineWidth = 2.6;
    g.beginPath(); g.arc(cp.x, by, isNext ? 21 : 16, 0, 7); g.fill(); g.stroke();
    g.font = `bold ${isNext ? 21 : 16}px ${FONT}`; g.textAlign = 'center';
    g.fillStyle = isNext ? '#22303f' : '#fff6e3';
    g.fillText(passed ? '✓' : String(i + 1), cp.x, by + (isNext ? 7.5 : 5.5));
    if (isNext) {
      g.font = `bold 19px ${FONT}`;
      g.strokeStyle = 'rgba(34,48,63,0.9)'; g.lineWidth = 5;
      g.strokeText(`🏁 ${cp.name}`, cp.x, by - 34);
      g.fillStyle = '#fff6e3'; g.fillText(`🏁 ${cp.name}`, cp.x, by - 34);
    }
  });
  // While racing home, the finish flags get their own golden pillar.
  if (race && race.next >= RACE_CHECKPOINTS.length) {
    const { x, y } = RACE_START;
    const grad = g.createLinearGradient(0, y - 380, 0, y + 16);
    grad.addColorStop(0, 'rgba(255,207,92,0)');
    grad.addColorStop(1, 'rgba(255,207,92,0.55)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x - 34, y + 16); g.lineTo(x - 17, y - 380);
    g.lineTo(x + 17, y - 380); g.lineTo(x + 34, y + 16);
    g.closePath(); g.fill();
  }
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
  drawWaterLife(g, time, darkness);
  if (BALLOON_DOCK.x > left && BALLOON_DOCK.x < right &&
      BALLOON_DOCK.y > top && BALLOON_DOCK.y < bottom) drawBalloonDock(g, time);
  drawRoute(g, state.route, time);
  // Garden beds and fence are ground: under every standing prop and
  // character, wherever in the plot they stand.
  if (GARDEN.x > left - 220 && GARDEN.x < right + 220 &&
      GARDEN.y > top - 220 && GARDEN.y < bottom + 220) {
    drawGardenGround(g, state, time);
  }
  drawRaceCheckpoints(g, state, time, { left, right, top, bottom });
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
      else if (p.kind === 'house') drawHouse(g, p, darkness, time);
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
  // Festival dressing and the fishing life, depth-sorted with everything else.
  for (const spot of FISHING_SPOTS) {
    if (spot.x < left || spot.x > right || spot.y < top || spot.y > bottom) continue;
    drawables.push({ y: spot.y - 6, draw: () => drawFishingSpot(g, spot, time) });
  }
  for (const fire of CAMPFIRES) {
    if (fire.x < left || fire.x > right || fire.y < top || fire.y > bottom) continue;
    drawables.push({ y: fire.y, draw: () => drawCampfire(g, fire, time, darkness) });
  }
  const stalls = [[596, 1436, '#e63946'], [892, 1572, '#2a9d8f'], [2218, 2166, '#00bbf9']];
  for (const [sx, sy, colour] of stalls) {
    if (sx < left || sx > right || sy < top || sy > bottom) continue;
    drawables.push({ y: sy + 18, draw: () => drawMarketStall(g, sx, sy, colour, time, darkness) });
  }
  const strings = [
    [548, 1412, 852, 1412], [548, 1642, 852, 1642],
    [1972, 2226, 2212, 2226],
    [1300, 922, 1640, 922], [1640, 922, 1980, 922], [1980, 922, 2290, 922],
  ];
  for (const [x1, y1, x2, y2] of strings) {
    if (Math.max(x1, x2) < left || Math.min(x1, x2) > right ||
        Math.max(y1, y2) < top || Math.min(y1, y2) > bottom) continue;
    drawables.push({ y: Math.max(y1, y2) + 30,
      draw: () => drawLanternString(g, x1, y1, x2, y2, time, darkness) });
  }
  for (const t of TREASURES) {
    if (t.x < left || t.x > right || t.y < top || t.y > bottom) continue;
    drawables.push({ y: t.y, draw: () => drawTreasure(g, t, state, time) });
  }
  if (RACE_START.x > left && RACE_START.x < right &&
      RACE_START.y > top && RACE_START.y < bottom) {
    drawables.push({ y: RACE_START.y + 44, draw: () => drawRaceFlags(g, state, time) });
  }
  if (NOTICE_BOARD.x > left && NOTICE_BOARD.x < right &&
      NOTICE_BOARD.y > top && NOTICE_BOARD.y < bottom) {
    drawables.push({ y: NOTICE_BOARD.y + 12,
      draw: () => drawNoticeBoard(g, state, time, darkness) });
  }
  if (DERBY_BOARD.x > left && DERBY_BOARD.x < right &&
      DERBY_BOARD.y > top && DERBY_BOARD.y < bottom) {
    drawables.push({ y: DERBY_BOARD.y + 12,
      draw: () => drawDerbyBoard(g, state, time, darkness) });
  }
  if (WORKSHOP.x > left && WORKSHOP.x < right &&
      WORKSHOP.y > top && WORKSHOP.y < bottom) {
    drawables.push({ y: WORKSHOP.y + 12,
      draw: () => drawWorkshopBench(g, state, time, darkness) });
  }
  if (GARDEN.x > left - 220 && GARDEN.x < right + 220 &&
      GARDEN.y > top - 220 && GARDEN.y < bottom + 220) {
    // Only the sign and gate sunflowers sort as standing props (their
    // bases sit at the north fence); the beds already drew as ground.
    drawables.push({ y: 1818,
      draw: () => drawGardenSign(g, state, time) });
  }
  for (const stone of WAYSTONES) {
    if (stone.x < left - 60 || stone.x > right + 60 ||
        stone.y < top - 60 || stone.y > bottom + 60) continue;
    drawables.push({ y: stone.y + 14,
      draw: () => drawWaystone(g, stone, state, time, darkness) });
  }
  const p = state.player;
  if (state.riding) {
    drawables.push({ y: p.y, draw: () => {
      drawVehicle(g, state.riding, time);
      drawCharacter(g, p.x - Math.cos(state.riding.angle) * 6, p.y - 16, {
        colour: '#2ec4b6', facing: Math.cos(state.riding.angle) >= 0 ? 1 : -1,
        moving: false, time, isPlayer: true });
      drawMiso(g, state, time);
    } });
  } else if (!state.flying) {
    drawables.push({ y: p.y, draw: () => drawCharacter(g, p.x, p.y, {
      colour: '#2ec4b6', facing: p.facing, moving: p.moving, time, isPlayer: true }) });
    drawables.push({ y: state.miso.y, draw: () => drawMiso(g, state, time) });
  }
  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.draw();
  // The sky layer: rings and the balloon float over rooftops and treetops.
  drawSkyRings(g, state, time, { left, right, top, bottom });
  drawBalloon(g, state, time, darkness);
  drawFishingLine(g, state, time);
  drawAmbientLife(g, view, state, time, darkness);
  // Lantern flare ring.
  if (state.flareTimer > 0) {
    // The ring expands to the flare's real radius — wider with the
    // workshop's Bright Festival Lantern.
    const r = Math.max(0, (0.45 - state.flareTimer) / 0.45 *
      (state.flareRadius || 175));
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
  drawFireworks(g, view, state, time);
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
    if (p.kind === 'lamp') glow(p.x, p.y - 66, 96, 0.28 * strength);
    else if (p.kind === 'greatLantern') glow(p.x, p.y - 76, 200, 0.34 * strength);
    else if (p.kind === 'lighthouse') glow(p.x, p.y - 275, 230, 0.38 * strength);
    else if (p.kind === 'shrine') {
      const lit = state.shrinesLit.some((id) =>
        Math.abs(p.x - ({ sakura: 2640, ridge: 2810, harbour: 2060 })[id]) < 4);
      glow(p.x, p.y - 52, lit ? 160 : 80, (lit ? 0.26 : 0.12) * strength);
    } else if (p.kind === 'house') glow(p.x, p.y - 20, 92, 0.13 * strength);
  }
  for (const v of state.vehicles) {
    if (v.x >= left && v.x <= right && v.y >= top && v.y <= bottom) {
      glow(v.x, v.y - 18, 108, 0.3 * strength);
    }
  }
  for (const fire of CAMPFIRES) {
    if (fire.x >= left && fire.x <= right && fire.y >= top && fire.y <= bottom) {
      glow(fire.x, fire.y - 22, 170, 0.27 * strength);
    }
  }
  // Lit waystones burn through the night wash, beams and all.
  for (const stone of WAYSTONES) {
    if (!isWaystoneLit(state, stone.id)) continue;
    if (stone.x >= left && stone.x <= right && stone.y >= top && stone.y <= bottom) {
      glow(stone.x, stone.y - 66, 190, 0.34 * strength);
    }
  }
  // The balloon's envelope lanterns, docked or drifting overhead.
  glow(state.balloon.x, state.balloon.y - state.balloon.alt * 205 - 178, 190, 0.3 * strength);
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
    // Golden hour: a warm wash with the low sun glowing from the west edge.
    g.fillStyle = `rgba(255,140,80,${0.17 * dusk})`;
    g.fillRect(0, 0, width, height);
    const sun = g.createRadialGradient(0, height * 0.42, 10, 0, height * 0.42, width * 0.62);
    sun.addColorStop(0, `rgba(255,176,92,${0.42 * dusk})`);
    sun.addColorStop(0.5, `rgba(255,140,90,${0.16 * dusk})`);
    sun.addColorStop(1, 'rgba(255,140,90,0)');
    g.fillStyle = sun; g.fillRect(0, 0, width, height);
  }
  // Drifting cloud shadows by day, so the light itself feels alive.
  if (darkness < 0.5) {
    for (let i = 0; i < 4; i += 1) {
      const cx = ((time * (13 + i * 4) + i * 520) % (width + 700)) - 350;
      const cy = ((i * 331) % Math.max(1, height)) + Math.sin(time * 0.1 + i) * 30;
      const cloud = g.createRadialGradient(cx, cy, 20, cx, cy, 300 + i * 60);
      cloud.addColorStop(0, `rgba(40,70,60,${0.13 * (1 - darkness * 1.6)})`);
      cloud.addColorStop(1, 'rgba(40,70,60,0)');
      g.fillStyle = cloud;
      g.beginPath(); g.ellipse(cx, cy, 340 + i * 60, 150 + i * 26, 0.2, 0, 7); g.fill();
    }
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
      g.fillStyle = `rgba(16,24,56,${clamp(darkness * 1.05, 0, 0.92)})`;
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
  // A soft vignette pulls the eye to the keeper at the centre of the frame.
  const vignette = g.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.42,
    width / 2, height / 2, Math.max(width, height) * 0.74);
  vignette.addColorStop(0, 'rgba(18,24,40,0)');
  vignette.addColorStop(1, 'rgba(18,24,40,0.3)');
  g.fillStyle = vignette; g.fillRect(0, 0, width, height);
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
