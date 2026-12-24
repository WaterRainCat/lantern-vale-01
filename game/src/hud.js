// Everything drawn over the world: the quest tracker, compass, circular minimap,
// the full valley map, dialogue, and the title / pause / help / victory screens.
import { WORLD, COLOURS, FONT } from './config.js';
import { LANDMARKS } from './world.js';
import { CHAPTERS, objectiveText, objectiveTarget } from './quests.js';
import { terrainCanvas, mapCanvas } from './render.js';
import { clamp } from './random.js';

export function panel(g, x, y, w, h, r = 16) {
  g.fillStyle = COLOURS.panel;
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 2;
  g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); g.stroke();
}
function text(g, str, x, y, size, colour = COLOURS.paper, align = 'left', bold = false) {
  g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  g.textAlign = align; g.fillStyle = colour;
  g.fillText(str, x, y);
}

export function drawQuestTracker(g, state) {
  const chapter = CHAPTERS[state.chapter];
  panel(g, 18, 18, 424, 96);
  const shortTitle = chapter ? chapter.title.split('· ')[1] : 'Free Roam';
  text(g, `📜 ${shortTitle}`, 38, 50, 19, COLOURS.gold, 'left', true);
  const objective = objectiveText(state);
  const words = objective.split(' ');
  let line = '', lines = [];
  for (const word of words) {
    if ((line + ' ' + word).length > 44) { lines.push(line); line = word; }
    else line = line ? line + ' ' + word : word;
  }
  lines.push(line);
  lines.slice(0, 2).forEach((l, i) => text(g, l, 38, 78 + i * 24, 17));
  const target = objectiveTarget(state);
  if (target) {
    const d = Math.round(Math.hypot(target[0] - state.player.x, target[1] - state.player.y) / 10);
    text(g, `⭐ ${d} m`, 424, 50, 17, COLOURS.gold, 'right', true);
  }
}

export function drawCompass(g, state, width) {
  const cx = width / 2;
  panel(g, cx - 190, 16, 380, 40, 20);
  const target = objectiveTarget(state);
  const marks = [['W', -Math.PI], ['NW', -2.36], ['N', -Math.PI / 2], ['NE', -0.79],
    ['E', 0], ['SE', 0.79], ['S', Math.PI / 2], ['SW', 2.36]];
  const heading = state.riding ? state.riding.angle : state.player.angle;
  for (const [label, angle] of marks) {
    let rel = angle - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.15) continue;
    text(g, label, cx + rel * 150, 43, label.length === 1 ? 18 : 14,
      label === 'N' ? COLOURS.gold : COLOURS.paper, 'center', label === 'N');
  }
  if (target) {
    let rel = Math.atan2(target[1] - state.player.y, target[0] - state.player.x) - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + clamp(rel, -1.15, 1.15) * 150;
    text(g, '⭐', x, 44, 18, COLOURS.gold, 'center');
  }
}

function drawMapContents(g, state, x, y, w, h, labels) {
  const sx = w / WORLD.width, sy = h / WORLD.height;
  const terrain = mapCanvas();
  if (terrain) g.drawImage(terrain, x, y, w, h);
  if (state.route && state.route.length > 1) {
    // The quest route along the roads: big gold dots with a dark halo, so it
    // stands out from the pale road it follows.
    const path = () => {
      g.beginPath();
      state.route.forEach(([px, py], i) => {
        const mx = x + px * sx, my = y + py * sy;
        if (i === 0) g.moveTo(mx, my); else g.lineTo(mx, my);
      });
    };
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.setLineDash([0.1, 15]);
    g.strokeStyle = 'rgba(96,58,8,0.75)'; g.lineWidth = 10;
    path(); g.stroke();
    g.strokeStyle = '#ffbe2e'; g.lineWidth = 7;
    path(); g.stroke();
    g.strokeStyle = '#fff3c4'; g.lineWidth = 2.6;
    path(); g.stroke();
    g.setLineDash([]);
  }
  for (const l of LANDMARKS) {
    const mx = x + l.x * sx, my = y + l.y * sy;
    const found = state.discovered.includes(l.id);
    g.fillStyle = found ? l.tint : 'rgba(255,246,227,0.55)';
    g.strokeStyle = '#22303f'; g.lineWidth = 2;
    g.beginPath(); g.arc(mx, my, labels ? 11 : 6, 0, 7); g.fill(); g.stroke();
    if (labels) {
      // Keep every label inside the map: edge landmarks nudge inward, and the
      // measured label is clamped to the map rect as a backstop.
      const label = `${l.icon} ${l.name}`;
      const nudge = { lighthouse: -92, castle: -64, ridge: -34, harbour: -10 }[l.id] || 0;
      const dy = { lighthouse: -40, castle: 38 }[l.id] || -20;
      g.font = `bold 16px ${FONT}`;
      const half = g.measureText(label).width / 2 + 9;
      const lx = clamp(mx + nudge, x + half + 4, x + w - half - 4);
      const ly = clamp(my + dy, y + 24, y + h - 8);
      g.fillStyle = 'rgba(255,246,227,0.88)';
      g.beginPath(); g.roundRect(lx - half, ly - 17, half * 2, 24, 12); g.fill();
      text(g, label, lx, ly, 16, '#22303f', 'center', true);
    }
  }
  const target = objectiveTarget(state);
  if (target) text(g, '⭐', x + target[0] * sx, y + target[1] * sy + 7, labels ? 26 : 17, '#ffcf5c', 'center');
  // Player arrow.
  const px = x + state.player.x * sx, py = y + state.player.y * sy;
  const angle = state.riding ? state.riding.angle : state.player.angle;
  g.save(); g.translate(px, py); g.rotate(angle);
  g.fillStyle = '#ffffff'; g.strokeStyle = '#22303f'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(13, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8);
  g.closePath(); g.fill(); g.stroke();
  g.restore();
}

export function drawMinimap(g, state, width) {
  const r = 104, cx = width - r - 22, cy = r + 22;
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip();
  // A window of the real terrain around the player, so the map matches the world.
  const span = 1500, terrain = terrainCanvas();
  if (terrain) {
    g.drawImage(terrain, state.player.x - span / 2, state.player.y - span / 2, span, span,
      cx - r, cy - r, r * 2, r * 2);
  }
  const scale = (r * 2) / span;
  if (state.route && state.route.length > 1) {
    const path = () => {
      g.beginPath();
      state.route.forEach(([px, py], i) => {
        const mx = cx + (px - state.player.x) * scale, my = cy + (py - state.player.y) * scale;
        if (i === 0) g.moveTo(mx, my); else g.lineTo(mx, my);
      });
    };
    g.lineCap = 'round'; g.setLineDash([0.1, 13]);
    g.strokeStyle = 'rgba(96,58,8,0.75)'; g.lineWidth = 9;
    path(); g.stroke();
    g.strokeStyle = '#ffbe2e'; g.lineWidth = 6;
    path(); g.stroke();
    g.setLineDash([]);
  }
  for (const l of LANDMARKS) {
    const mx = cx + (l.x - state.player.x) * scale, my = cy + (l.y - state.player.y) * scale;
    if (Math.hypot(mx - cx, my - cy) > r - 8) continue;
    g.fillStyle = l.tint; g.strokeStyle = '#22303f'; g.lineWidth = 2;
    g.beginPath(); g.arc(mx, my, 7, 0, 7); g.fill(); g.stroke();
  }
  const target = objectiveTarget(state);
  if (target) {
    const mx = cx + (target[0] - state.player.x) * scale;
    const my = cy + (target[1] - state.player.y) * scale;
    const d = Math.hypot(mx - cx, my - cy);
    const cl = d > r - 18 ? (r - 18) / d : 1;
    text(g, '⭐', cx + (mx - cx) * cl, cy + (my - cy) * cl + 7, 19, '#ffcf5c', 'center');
  }
  g.restore();
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 4;
  g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke();
  g.strokeStyle = 'rgba(24,34,48,0.85)'; g.lineWidth = 9;
  g.beginPath(); g.arc(cx, cy, r + 5, 0, 7); g.stroke();
  g.fillStyle = 'rgba(24,34,48,0.8)'; g.beginPath(); g.arc(cx, cy - r + 17, 13, 0, 7); g.fill();
  text(g, 'N', cx, cy - r + 23, 16, COLOURS.gold, 'center', true);
  // Player arrow at the centre.
  const angle = state.riding ? state.riding.angle : state.player.angle;
  g.save(); g.translate(cx, cy); g.rotate(angle);
  g.fillStyle = '#ffffff'; g.strokeStyle = '#22303f'; g.lineWidth = 2;
  g.beginPath(); g.moveTo(14, 0); g.lineTo(-9, -9); g.lineTo(-4, 0); g.lineTo(-9, 9);
  g.closePath(); g.fill(); g.stroke();
  g.restore();
  text(g, 'M · map', cx, cy + r + 30, 15, COLOURS.paper, 'center');
}

export function drawBigMap(g, state, width, height) {
  g.fillStyle = 'rgba(16,24,38,0.78)'; g.fillRect(0, 0, width, height);
  const w = Math.min(width - 120, (height - 170) * (WORLD.width / WORLD.height));
  const h = w * (WORLD.height / WORLD.width);
  const x = (width - w) / 2, y = (height - h) / 2 + 26;
  panel(g, x - 18, y - 64, w + 36, h + 96, 20);
  text(g, '🏮  Lantern Vale', width / 2, y - 26, 30, COLOURS.gold, 'center', true);
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, 12); g.clip();
  drawMapContents(g, state, x, y, w, h, true);
  g.restore();
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 3;
  g.beginPath(); g.roundRect(x, y, w, h, 12); g.stroke();
  text(g, '⭐ quest route   ·   ● landmark   ·   ➤ you        M / Esc to close',
    width / 2, y + h + 34, 17, COLOURS.paper, 'center');
}

export function drawStatusBars(g, state, height) {
  panel(g, 18, height - 108, 330, 90);
  let hearts = '';
  for (let i = 0; i < 5; i += 1) hearts += i < state.hearts ? '❤️' : '🖤';
  text(g, hearts, 38, height - 72, 21);
  text(g, `🪙 ${state.coins}`, 196, height - 72, 19, COLOURS.gold, 'left', true);
  text(g, `💎 ${state.shards}/20`, 272, height - 72, 17, '#a0e6ff', 'left', true);
  // Stamina.
  g.fillStyle = 'rgba(255,246,227,0.22)';
  g.beginPath(); g.roundRect(38, height - 56, 190, 13, 7); g.fill();
  g.fillStyle = '#2ec4b6';
  g.beginPath(); g.roundRect(38, height - 56, 190 * clamp(state.stamina, 0, 1), 13, 7); g.fill();
  const clock = ['🌅 Dawn', '☀️ Day', '🌇 Dusk', '🌙 Night'][Math.floor(((state.dayPhase + 0.125) % 1) * 4)];
  text(g, clock, 240, height - 44, 16);
}

export function drawControlsHint(g, state, width, height) {
  const lines = state.riding
    ? [`🚗 ${state.riding.name} · ${Math.abs(Math.round(state.riding.speed / 6))} km/h`,
       'W/S drive · A/D steer · F get out']
    : ['WASD move · Shift sprint · Space flare',
       'E talk · F ride · M map · P pause'];
  panel(g, width - 348, height - 92, 330, 74);
  lines.forEach((l, i) => text(g, l, width - 183, height - 58 + i * 27, 16.5, COLOURS.paper, 'center', i === 0));
}

export function drawPrompt(g, label, width, height) {
  if (!label) return;
  g.font = `bold 19px ${FONT}`;
  const w = g.measureText(label).width + 44;
  panel(g, width / 2 - w / 2, height - 168, w, 46, 23);
  text(g, label, width / 2, height - 138, 19, COLOURS.paper, 'center', true);
}

export function drawDialogue(g, dialogue, width, height) {
  if (!dialogue) return;
  panel(g, width / 2 - 380, height - 252, 760, 118, 18);
  text(g, dialogue.name, width / 2 - 348, height - 212, 20, COLOURS.gold, 'left', true);
  text(g, dialogue.line, width / 2 - 348, height - 178, 19);
  text(g, 'E / click ▸', width / 2 + 348, height - 150, 15, 'rgba(255,246,227,0.7)', 'right');
}

export function drawBanner(g, banner, width) {
  if (!banner || banner.life <= 0) return;
  const alpha = clamp(banner.life, 0, 1);
  g.save(); g.globalAlpha = alpha;
  text(g, banner.icon, width / 2, 148, 40, COLOURS.paper, 'center');
  g.font = `bold 40px ${FONT}`; g.textAlign = 'center';
  g.strokeStyle = 'rgba(34,48,63,0.85)'; g.lineWidth = 7;
  g.strokeText(banner.title, width / 2, 198);
  g.fillStyle = COLOURS.paper; g.fillText(banner.title, width / 2, 198);
  if (banner.sub) {
    g.font = `bold 19px ${FONT}`; g.textAlign = 'center';
    g.strokeStyle = 'rgba(34,48,63,0.85)'; g.lineWidth = 5;
    g.strokeText(banner.sub, width / 2, 230);
    g.fillStyle = COLOURS.gold; g.fillText(banner.sub, width / 2, 230);
  }
  g.restore();
}

export function button(g, x, y, w, h, label, hot) {
  g.fillStyle = hot ? '#ffcf5c' : 'rgba(24,34,48,0.85)';
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 2.5;
  g.beginPath(); g.roundRect(x, y, w, h, 16); g.fill(); g.stroke();
  text(g, label, x + w / 2, y + h / 2 + 8, 22, hot ? '#22303f' : COLOURS.paper, 'center', true);
  return { x, y, w, h, label };
}
export function hitButton(buttons, mx, my) {
  return buttons.find((b) => mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) || null;
}

export function drawTitle(g, width, height, hasSave, mouse, time) {
  const grad = g.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(16,24,52,0.42)');
  grad.addColorStop(0.55, 'rgba(16,24,38,0.18)');
  grad.addColorStop(1, 'rgba(16,24,38,0.72)');
  g.fillStyle = grad; g.fillRect(0, 0, width, height);
  // Floating festival lanterns.
  for (let i = 0; i < 26; i += 1) {
    const x = ((i * 211) % width) + Math.sin(time * 0.7 + i) * 18;
    const y = height - ((time * 26 + i * 97) % (height + 120)) + 60;
    const glow = g.createRadialGradient(x, y, 2, x, y, 42);
    glow.addColorStop(0, 'rgba(255,190,90,0.75)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x, y, 42, 0, 7); g.fill();
    g.fillStyle = ['#ffb347', '#ef7aa0', '#ffd166', '#2ec4b6'][i % 4];
    g.beginPath(); g.ellipse(x, y, 11, 14, 0, 0, 7); g.fill();
  }
  text(g, '🏮', width / 2, height * 0.2, 54, COLOURS.paper, 'center');
  g.font = `bold 76px ${FONT}`; g.textAlign = 'center';
  g.strokeStyle = 'rgba(34,48,63,0.9)'; g.lineWidth = 12;
  g.strokeText('LANTERN VALE', width / 2, height * 0.2 + 82);
  g.fillStyle = '#fff6e3'; g.fillText('LANTERN VALE', width / 2, height * 0.2 + 82);
  text(g, 'An open world of villages, a lake, a lighthouse and one dark festival to relight',
    width / 2, height * 0.2 + 124, 20, COLOURS.gold, 'center', true);
  text(g, 'Cross it on foot, by lantern cart or by boat — follow the gold route, or wander.',
    width / 2, height * 0.2 + 154, 17.5, COLOURS.paper, 'center');
  const buttons = [];
  const bw = 320, bx = width / 2 - bw / 2;
  let by = height * 0.58;
  const add = (label) => {
    const hot = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + 58;
    buttons.push(button(g, bx, by, bw, 58, label, hot));
    by += 74;
  };
  add(hasSave ? '▶  Continue the journey' : '▶  Begin the journey');
  if (hasSave) add('✦  New journey');
  add('?  How to play');
  text(g, 'WASD move · E talk · F ride the cart · M map · Space lantern flare',
    width / 2, height - 34, 16, 'rgba(255,246,227,0.85)', 'center');
  return buttons;
}

export function drawHelp(g, width, height, mouse) {
  g.fillStyle = 'rgba(16,24,38,0.82)'; g.fillRect(0, 0, width, height);
  panel(g, width / 2 - 420, height / 2 - 300, 840, 600, 22);
  text(g, 'How to play', width / 2, height / 2 - 238, 36, COLOURS.gold, 'center', true);
  const rows = [
    ['W A S D / arrows', 'Walk the valley (the camera follows you)'],
    ['Shift', 'Sprint — watch the teal stamina bar'],
    ['E', 'Talk to villagers, light shrines, hand in quests'],
    ['F', 'Get in / out of the lantern cart or the firefly boat'],
    ['W S + A D in a vehicle', 'Drive and steer; roads are faster than grass'],
    ['Space', 'Lantern flare — scatters shadow wisps after dark'],
    ['M', 'Full valley map with landmarks and your gold route'],
    ['P / Esc', 'Pause        H  this help        N  mute'],
    ['Mouse', 'Menus and dialogue'],
  ];
  rows.forEach(([key, what], i) => {
    const y = height / 2 - 186 + i * 42;
    text(g, key, width / 2 - 380, y, 18, COLOURS.gold, 'left', true);
    text(g, what, width / 2 - 92, y, 18);
  });
  text(g, 'Relight the three shrines and bring the festival back. Star shards 💎 hide where roads bend.',
    width / 2, height / 2 + 216, 17, COLOURS.paper, 'center');
  const bx = width / 2 - 140, by = height / 2 + 240;
  const hot = mouse.x >= bx && mouse.x <= bx + 280 && mouse.y >= by && mouse.y <= by + 52;
  return [button(g, bx, by, 280, 52, 'Back', hot)];
}

export function drawPause(g, width, height, mouse) {
  g.fillStyle = 'rgba(16,24,38,0.66)'; g.fillRect(0, 0, width, height);
  text(g, '⏸  Paused', width / 2, height / 2 - 130, 44, COLOURS.paper, 'center', true);
  const buttons = [];
  const bw = 320, bx = width / 2 - bw / 2;
  let by = height / 2 - 70;
  for (const label of ['▶  Keep exploring', '?  How to play', '🏠  Title screen']) {
    const hot = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + 58;
    buttons.push(button(g, bx, by, bw, 58, label, hot));
    by += 74;
  }
  return buttons;
}

export function drawVictory(g, state, width, height, mouse, time) {
  g.fillStyle = 'rgba(20,26,52,0.55)'; g.fillRect(0, 0, width, height);
  for (let i = 0; i < 90; i += 1) {
    const x = ((i * 173 + time * 60) % width);
    const y = ((i * 239 + time * 130) % height);
    g.fillStyle = ['#ffcf5c', '#ef7aa0', '#2ec4b6', '#fff6e3'][i % 4];
    g.save(); g.translate(x, y); g.rotate(time * 3 + i);
    g.fillRect(-5, -2.5, 10, 5); g.restore();
  }
  panel(g, width / 2 - 400, height / 2 - 250, 800, 500, 24);
  text(g, '🎆', width / 2, height / 2 - 168, 52, COLOURS.paper, 'center');
  text(g, 'The Lantern Festival Burns Bright!', width / 2, height / 2 - 104, 37, COLOURS.gold, 'center', true);
  text(g, 'Every shrine is lit, the windmill turns, and the whole valley glows.',
    width / 2, height / 2 - 60, 19);
  const mins = Math.floor(state.playSeconds / 60), secs = Math.floor(state.playSeconds % 60);
  const stats = [
    `🪙  Coins earned: ${state.coins}`,
    `💎  Star shards: ${state.shards} / 20`,
    `🗺️  Landmarks discovered: ${state.discovered.length} / ${LANDMARKS.length}`,
    `⏱️  Journey time: ${mins}m ${String(secs).padStart(2, '0')}s`,
  ];
  stats.forEach((s, i) => text(g, s, width / 2, height / 2 - 6 + i * 40, 21, COLOURS.paper, 'center', true));
  const buttons = [];
  const bw = 360, bx = width / 2 - bw / 2;
  let by = height / 2 + 168;
  for (const label of ['🌄  Keep exploring the vale', '🏠  Title screen']) {
    const hot = mouse.x >= bx && mouse.x <= bx + bw && mouse.y >= by && mouse.y <= by + 54;
    buttons.push(button(g, bx, by, bw, 54, label, hot));
    by += 68;
  }
  return buttons;
}
