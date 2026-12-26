// Everything drawn over the world: the quest tracker, compass, circular minimap,
// the full valley map, dialogue, and the title / pause / help / victory screens.
import { WORLD, COLOURS, FONT } from './config.js';
import { LANDMARKS } from './world.js';
import { CHAPTERS, objectiveText, objectiveTarget } from './quests.js';
import { FISH_SPECIES, FISHING_SPOTS, CAMPFIRES, ACHIEVEMENTS, speciesKnown, BITE_WINDOW } from './fishing.js';
import { terrainCanvas, mapCanvas } from './render.js';
import { BALLOON_DOCK, BOARD_RADIUS, SKY_RINGS, nearestSkyRing } from './balloon.js';
import { TREASURES, RACE_START, RACE_CHECKPOINTS, raceTarget, formatRaceTime } from './adventure.js';
import { NOTICE_BOARD, commissionLine, commissionTarget } from './commissions.js';
import { DERBY_BOARD, DERBY_SECONDS, derbyStandings, nextMedal,
  formatDerbyTime, derbyLine } from './derby.js';
import { WORKSHOP, CRAFTS, hasCraft, craftsOwned,
  nextAffordableCraft } from './workshop.js';
import { GARDEN, ripeCount, growingCount, nextRipeSeconds } from './garden.js';
import { WAYSTONES, isWaystoneLit, waystonesLitCount,
  nearestUnlitWaystone } from './waystones.js';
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

// measureText under-reports colour-emoji width in some browsers (the 🐱/💰
// in the controls hint rendered wider than measured and spilled past its
// panel), so fit calculations add a safety allowance per pictograph.
function emojiPad(str, size) {
  const n = (str.match(/\p{Extended_Pictographic}/gu) || []).length;
  return n * size * 0.9;
}
function measuredWidth(g, str, size, bold = false) {
  g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
  return g.measureText(str).width + emojiPad(str, size);
}

// Below this width the full-size tracker (424) and centred compass (380)
// would overlap, so both shrink: the tracker narrows to 300 and the compass
// fits into the gap between tracker and minimap. At 1280 the layout is the
// original one, pixel for pixel.
const NARROW_HUD = 1240;
const TRACKER_NARROW_W = 300;

export function drawQuestTracker(g, state, width) {
  const chapter = CHAPTERS[state.chapter];
  const narrow = width < NARROW_HUD;
  const w = narrow ? TRACKER_NARROW_W : 424;
  // An active commission gets its own line, so the panel grows a row —
  // the guide card below starts at 188 and still clears it.
  const commission = commissionLine(state);
  panel(g, 18, 18, w, commission ? 150 : 122);
  const shortTitle = chapter ? chapter.title.split('· ')[1] : 'Free Roam';
  const target = objectiveTarget(state);
  const dist = target
    ? `⭐ ${Math.round(Math.hypot(target[0] - state.player.x, target[1] - state.player.y) / 10)} m`
    : '';
  // Title shrinks to leave room for the distance on the same line.
  let titleSize = narrow ? 17 : 19;
  g.font = `bold ${dist ? 17 : 0}px ${FONT}`;
  const distW = dist ? g.measureText(dist).width + 12 : 0;
  g.font = `bold ${titleSize}px ${FONT}`;
  const title = `📜 ${shortTitle}`;
  const titleAvail = w - 40 - distW;
  if (g.measureText(title).width > titleAvail) {
    titleSize = Math.max(13, titleSize * titleAvail / g.measureText(title).width);
  }
  text(g, title, 38, 50, titleSize, COLOURS.gold, 'left', true);
  const objective = objectiveText(state);
  const words = objective.split(' ');
  let line = '', lines = [];
  if (narrow) {
    // Wrap by measured width at the smaller size, so the longest objective
    // (chapter 5) still fits the two lines the panel has room for.
    g.font = `15px ${FONT}`;
    for (const word of words) {
      const next = line ? line + ' ' + word : word;
      if (line && g.measureText(next).width > w - 40) { lines.push(line); line = word; }
      else line = next;
    }
  } else {
    for (const word of words) {
      if ((line + ' ' + word).length > 44) { lines.push(line); line = word; }
      else line = line ? line + ' ' + word : word;
    }
  }
  lines.push(line);
  lines.slice(0, 2).forEach((l, i) =>
    text(g, l, 38, narrow ? 76 + i * 22 : 78 + i * 24, narrow ? 15 : 17));
  if (dist) text(g, dist, 18 + w - 18, 50, 17, COLOURS.gold, 'right', true);
  // A "nearby discoveries" line under the quest, so the valley's side
  // content — balloon, sky rings, fishing — is visible from the first minute
  // instead of hiding behind the main quest.
  const metres = (x, y) => Math.round(Math.hypot(x - state.player.x, y - state.player.y) / 10);
  // The (G) hint only appears when G would actually board: on foot, not in
  // dialogue, and inside the boarding radius. Far away or at a vehicle's
  // wheel it read as a promise the key could not keep.
  const canBoard = !state.flying && !state.riding && !state.dialogue &&
    Math.hypot(state.balloon.x - state.player.x, state.balloon.y - state.player.y) <= BOARD_RADIUS;
  let nearby;
  if (state.flying) {
    const next = nearestSkyRing(state);
    nearby = next
      ? `🎈 Airborne · ⭕ ${next.ring.name} ${metres(next.ring.x, next.ring.y)} m · rings ${state.skyRings.length}/12`
      : '🎈 Airborne · ⭕ all 12 sky rings threaded!';
  } else if (state.race) {
    const target = raceTarget(state.race);
    nearby = `🏁 Time trial ${formatRaceTime(state.race.time)} · next: ${target.name} ${metres(target.x, target.y)} m`;
  } else if (state.derby) {
    nearby = `${derbyLine(state)} · 🎣 cast at any bank (Q)`;
  } else if (ripeCount(state) > 0) {
    nearby = `🌻 ${ripeCount(state)} crop${ripeCount(state) > 1 ? 's' : ''} ripe in the Keeper's Garden · ${metres(GARDEN.x, GARDEN.y)} m · E harvest`;
  } else if (growingCount(state) > 0 && nextRipeSeconds(state) <= 45) {
    nearby = `🌻 Garden: ${growingCount(state)} growing · next ripe in ~${Math.ceil(nextRipeSeconds(state))}s${state.weather === 'rain' ? ' · 🌧️ rain waters them' : ''}`;
  } else if (state.skyRings.length < 12) {
    const dockD = metres(state.balloon.x, state.balloon.y);
    // The workshop takes the last slot until every upgrade is crafted —
    // and glows with the craft you can afford right now, so the coin
    // economy is visible from the first minute, not just at the bench.
    const affordable = nextAffordableCraft(state);
    const bench = craftsOwned(state) >= 6
      ? '🏆 derby'
      : affordable
        ? `🔨 ${affordable.name} ${affordable.price}🪙!`
        : `🔨 workshop ${metres(WORKSHOP.x, WORKSHOP.y)}m`;
    nearby = `✦ Nearby: 🎈 ${dockD}m${canBoard ? ' (G)' : ''} · ⭕ ${state.skyRings.length}/12 · 💰 ${state.treasuresDug.length}/10 · 🌀 ${waystonesLitCount(state)}/8 · ${bench}`;
  } else {
    const dockD = metres(state.balloon.x, state.balloon.y);
    nearby = canBoard
      ? `✦ Nearby: 🎈 balloon (G) · 🐱 Miso · 💰 ${state.treasuresDug.length}/10 · 🌀 ${waystonesLitCount(state)}/8 · 🔨 crafts ${craftsOwned(state)}/6`
      : `✦ Nearby: 🎈 ${dockD}m · 🐱 Miso · 💰 ${state.treasuresDug.length}/10 · 🌀 ${waystonesLitCount(state)}/8 · 🔨 crafts ${craftsOwned(state)}/6`;
  }
  if (commission) {
    let commissionSize = narrow ? 13.5 : 15;
    g.font = `bold ${commissionSize}px ${FONT}`;
    const commissionW = measuredWidth(g, commission, commissionSize, true);
    if (commissionW > w - 40) {
      commissionSize = Math.max(11, commissionSize * (w - 40) / commissionW);
    }
    text(g, commission, 38, 126, commissionSize, '#ffd166', 'left', true);
  }
  let nearbySize = narrow ? 13.5 : 15;
  // measuredWidth counts the emoji allowance measureText misses — without
  // it the longest nearby line (an affordable craft named in full) spilled
  // past the tracker panel's right edge.
  const nearbyW = measuredWidth(g, nearby, nearbySize, true);
  if (nearbyW > w - 40) {
    nearbySize = Math.max(10, nearbySize * (w - 40) / nearbyW);
  }
  text(g, nearby, 38, commission ? 152 : 128, nearbySize, '#a0e6ff', 'left', true);
}

/**
 * The keeper's first steps: a small checklist under the quest tracker for
 * the opening minutes, ticking off talking, fishing, flying and opening the
 * map — the four things that show a new player how much game there is.
 */
export function drawGuideCard(g, state, width) {
  if (!state.guideTimer || state.guideTimer <= 0 || state.guideRewarded) return;
  const steps = [
    [state.chapter >= 1, 'Talk to Elder Maro (E)'],
    [state.hasCast || state.fishTotal >= 1, 'Cast a line at a 🎣 bank (Q)'],
    [state.flights >= 1, 'Ride the 🎈 balloon east of the plaza (G)'],
    [state.seenMap, 'Open the valley map / journal (M / B)'],
  ];
  if (steps.every(([done]) => done)) return;
  const narrow = width < NARROW_HUD;
  const w = narrow ? TRACKER_NARROW_W : 424;
  const alpha = clamp(state.guideTimer, 0, 1);
  g.save(); g.globalAlpha = alpha;
  panel(g, 18, 188, w, 128);
  text(g, '🏮 Keeper’s first steps', 38, 216, 16.5, COLOURS.gold, 'left', true);
  text(g, '+40 🪙', 18 + w - 18, 216, 15, COLOURS.gold, 'right', true);
  steps.forEach(([done, label], i) => {
    const y = 242 + i * 19;
    text(g, done ? '✅' : '○', 40, y, 14.5, COLOURS.paper, 'left');
    let size = narrow ? 13.5 : 15;
    g.font = `${size}px ${FONT}`;
    if (g.measureText(label).width > w - 76) {
      size = Math.max(11, size * (w - 76) / g.measureText(label).width);
    }
    text(g, label, 66, y, size,
      done ? 'rgba(255,246,227,0.55)' : COLOURS.paper, 'left', !done);
  });
  g.restore();
}

export function drawCompass(g, state, width) {
  const narrow = width < NARROW_HUD;
  // Narrow: sit in the free strip between the tracker and the minimap
  // (whose left edge is width - 22 - 2*104), as wide as that strip allows.
  const stripL = 18 + TRACKER_NARROW_W + 8;
  const stripR = width - 22 - 208 - 8;
  const w = narrow ? Math.min(380, stripR - stripL) : 380;
  const cx = narrow ? (stripL + stripR) / 2 : width / 2;
  const spread = (w / 2 - 18) / 1.15; // px per radian, marks capped at ±1.15
  panel(g, cx - w / 2, 16, w, 40, 20);
  const target = objectiveTarget(state);
  const marks = [['W', -Math.PI], ['NW', -2.36], ['N', -Math.PI / 2], ['NE', -0.79],
    ['E', 0], ['SE', 0.79], ['S', Math.PI / 2], ['SW', 2.36]];
  const heading = state.riding ? state.riding.angle : state.player.angle;
  for (const [label, angle] of marks) {
    let rel = angle - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    if (Math.abs(rel) > 1.15) continue;
    text(g, label, cx + rel * spread, 43,
      label.length === 1 ? (narrow ? 16 : 18) : (narrow ? 13 : 14),
      label === 'N' ? COLOURS.gold : COLOURS.paper, 'center', label === 'N');
  }
  if (target) {
    let rel = Math.atan2(target[1] - state.player.y, target[0] - state.player.x) - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + clamp(rel, -1.15, 1.15) * spread;
    text(g, '⭐', x, 44, narrow ? 16 : 18, COLOURS.gold, 'center');
  }
  const pin = commissionTarget(state);
  if (pin) {
    let rel = Math.atan2(pin.y - state.player.y, pin.x - state.player.x) - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + clamp(rel, -1.15, 1.15) * spread;
    text(g, '📌', x, 44, narrow ? 14 : 16, COLOURS.gold, 'center');
  }
  // The derby trophy board at the harbour, so the tournament is findable
  // from anywhere in the vale.
  {
    let rel = Math.atan2(DERBY_BOARD.y - state.player.y,
      DERBY_BOARD.x - state.player.x) - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + clamp(rel, -1.15, 1.15) * spread;
    text(g, '🏆', x, 44, narrow ? 14 : 16, COLOURS.gold, 'center');
  }
  // The Lantern Workshop bench in the village, until every upgrade is made.
  if (craftsOwned(state) < 6) {
    let rel = Math.atan2(WORKSHOP.y - state.player.y,
      WORKSHOP.x - state.player.x) - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + clamp(rel, -1.15, 1.15) * spread;
    text(g, '🔨', x, 44, narrow ? 14 : 16, COLOURS.gold, 'center');
  }
  // The nearest unlit waystone, until the whole network burns.
  const unlit = nearestUnlitWaystone(state);
  if (unlit && unlit.d < 950) {
    let rel = Math.atan2(unlit.waystone.y - state.player.y,
      unlit.waystone.x - state.player.x) - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + clamp(rel, -1.15, 1.15) * spread;
    text(g, '🌀', x, 44, narrow ? 14 : 16, COLOURS.gold, 'center');
  }
  // A ripe garden calls out on the compass until it is harvested.
  if (ripeCount(state) > 0) {
    let rel = Math.atan2(GARDEN.y - state.player.y,
      GARDEN.x - state.player.x) - heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const x = cx + clamp(rel, -1.15, 1.15) * spread;
    text(g, '🌻', x, 44, narrow ? 14 : 16, COLOURS.gold, 'center');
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
  }
  if (labels) {
    // Label type and nudges scale with the map (16px at the 1280×720 map
    // width of ~702): on a small map full-size labels collided — Pinewood
    // Hollow hid under Mirror Lake Lighthouse at 800×500. As a backstop each
    // label also tries offsets above/below its spot until its pill clears
    // every pill already placed, and stays clamped inside the map rect.
    const k = Math.min(1, w / 702);
    const size = Math.max(11, 16 * k);
    const pillH = size + 8;
    const placed = [];
    for (const l of LANDMARKS) {
      const mx = x + l.x * sx, my = y + l.y * sy;
      const label = `${l.icon} ${l.name}`;
      const nudge = ({ lighthouse: -92, castle: -64, ridge: -34, harbour: -10 }[l.id] || 0) * k;
      const dy = { lighthouse: -40, castle: 38 }[l.id] || -20;
      g.font = `bold ${size}px ${FONT}`;
      const half = g.measureText(label).width / 2 + 7 * k + 2;
      const lx = clamp(mx + nudge, x + half + 4, x + w - half - 4);
      let ly = clamp(my + dy, y + pillH, y + h - 8);
      for (const off of [0, pillH + 4, -(pillH + 4), 2 * (pillH + 4), -2 * (pillH + 4)]) {
        const cand = clamp(my + dy + off, y + pillH, y + h - 8);
        const clash = placed.some((p) =>
          Math.abs(p.lx - lx) < p.half + half && Math.abs(p.ly - cand) < pillH);
        ly = cand;
        if (!clash) break;
      }
      placed.push({ lx, ly, half });
      g.fillStyle = 'rgba(255,246,227,0.88)';
      g.beginPath(); g.roundRect(lx - half, ly - pillH + 7, half * 2, pillH, pillH / 2); g.fill();
      text(g, label, lx, ly, size, '#22303f', 'center', true);
    }
  }
  if (labels) {
    // Fishing banks and campfires, so the journal's waters are findable.
    for (const spot of FISHING_SPOTS) {
      text(g, '🎣', x + spot.x * sx, y + spot.y * sy + 7, 19, '#fff6e3', 'center');
    }
    for (const fire of CAMPFIRES) {
      text(g, '🔥', x + fire.x * sx, y + fire.y * sy + 7, 17, '#fff6e3', 'center');
    }
    // Unthreaded sky rings as gold hoops, and the balloon where it waits.
    // Three rings hang right over their landmark's label pill; nudge those
    // hoops clear of the name, like the treasure/checkpoint markers below.
    const ringNudge = {
      'ring-sakura': [0, -28], 'ring-harbour': [-36, -26], 'ring-windmill': [0, -30],
    };
    for (const ring of SKY_RINGS) {
      if (state.skyRings.includes(ring.id)) continue;
      const [nx, ny] = ringNudge[ring.id] || [0, 0];
      g.strokeStyle = '#ffbe2e'; g.lineWidth = 2.6;
      g.beginPath(); g.arc(x + ring.x * sx + nx, y + ring.y * sy + ny, 7, 0, 7); g.stroke();
    }
    text(g, '🎈', x + state.balloon.x * sx, y + state.balloon.y * sy + 8, 21, '#fff6e3', 'center');
    // Treasure clues Miso has sniffed out, and the caches already dug.
    // A few markers sit right on a landmark label pill at their true spot,
    // so they nudge a little clear of the name (the clue is approximate
    // anyway — Miso's nose, not a survey pin).
    const treasureNudge = {
      'treasure-pinewood': [16, 14], 'treasure-sakura': [-20, -18],
      'treasure-harbour': [22, -20], 'treasure-meadow': [14, -16],
    };
    for (const t of TREASURES) {
      const [nx, ny] = treasureNudge[t.id] || [0, 0];
      const mx = x + t.x * sx + nx, my = y + t.y * sy + ny;
      if (state.treasuresDug.includes(t.id)) {
        text(g, '💰', mx, my + 6, 15, '#fff6e3', 'center');
      } else if (state.treasureClues.includes(t.id)) {
        g.fillStyle = '#ffbe2e'; g.strokeStyle = '#22303f'; g.lineWidth = 2;
        g.beginPath(); g.arc(mx, my, 10, 0, 7); g.fill(); g.stroke();
        text(g, '?', mx, my + 6, 16, '#22303f', 'center', true);
      }
    }
    // The time-trial flags, and its checkpoints while a trial is running.
    // The flags and the sakura/harbour checkpoints land on their landmark
    // label pills at true scale, so those markers step aside a little.
    text(g, '🏁', x + RACE_START.x * sx - 38, y + RACE_START.y * sy + 18, 20, '#fff6e3', 'center');
    // The notice board, and a pulsing pin on the active commission's target
    // (nudged clear of the village label pill when it points at the board).
    text(g, '📌', x + NOTICE_BOARD.x * sx + 30, y + NOTICE_BOARD.y * sy + 4, 19, '#fff6e3', 'center');
    // The derby trophy board on the harbour dock, nudged west of the
    // harbour label pill and its fishing-bank marker.
    text(g, '🏆', x + DERBY_BOARD.x * sx - 26, y + DERBY_BOARD.y * sy + 16, 20, '#fff6e3', 'center');
    // The Lantern Workshop bench, south-east of the village plaza.
    text(g, '🔨', x + WORKSHOP.x * sx + 34, y + WORKSHOP.y * sy + 22, 19, '#fff6e3', 'center');
    // The Keeper's Garden south-west of the plaza; ripe crops ring in gold.
    if (ripeCount(state) > 0) {
      g.strokeStyle = '#ffbe2e'; g.lineWidth = 2.6;
      g.beginPath(); g.arc(x + GARDEN.x * sx - 46, y + GARDEN.y * sy + 40, 13, 0, 7); g.stroke();
    }
    text(g, '🌻', x + GARDEN.x * sx - 46, y + GARDEN.y * sy + 47, 19, '#fff6e3', 'center');
    // The eight waystone lanterns: lit ones ringed in gold (fast travel),
    // sleeping ones dim until the keeper reaches and lights them.
    const waystoneNudge = {
      'waystone-village': [26, 16], 'waystone-pinewood': [30, 20],
      'waystone-windmill': [-32, 18], 'waystone-harbour': [34, 22],
    };
    for (const stone of WAYSTONES) {
      const [nx, ny] = waystoneNudge[stone.id] || [0, 0];
      const mx = x + stone.x * sx + nx, my = y + stone.y * sy + ny;
      if (isWaystoneLit(state, stone.id)) {
        g.strokeStyle = '#ffbe2e'; g.lineWidth = 2.6;
        g.beginPath(); g.arc(mx, my, 12, 0, 7); g.stroke();
      }
      g.globalAlpha = isWaystoneLit(state, stone.id) ? 1 : 0.55;
      text(g, '🌀', mx, my + 6, 16, '#fff6e3', 'center');
      g.globalAlpha = 1;
    }
    const pinTarget = commissionTarget(state);
    if (pinTarget && Math.hypot(pinTarget.x - NOTICE_BOARD.x, pinTarget.y - NOTICE_BOARD.y) > 60) {
      const mx = x + pinTarget.x * sx, my = y + pinTarget.y * sy;
      g.strokeStyle = '#ffbe2e'; g.lineWidth = 2.6;
      g.beginPath(); g.arc(mx, my, 13, 0, 7); g.stroke();
      text(g, '📌', mx, my + 7, 19, '#fff6e3', 'center');
    }
    if (state.race) {
      const checkpointNudge = { 5: [24, 20], 6: [-6, -32], 7: [-26, 22] };
      RACE_CHECKPOINTS.forEach((cp, i) => {
        const [nx, ny] = checkpointNudge[i] || [0, 0];
        const mx = x + cp.x * sx + nx, my = y + cp.y * sy + ny;
        const isNext = state.race.next === i;
        g.fillStyle = i < state.race.next ? '#2e9e63' : isNext ? '#ffbe2e' : 'rgba(24,34,48,0.9)';
        g.strokeStyle = '#fff6e3'; g.lineWidth = 2;
        g.beginPath(); g.arc(mx, my, isNext ? 12 : 9, 0, 7); g.fill(); g.stroke();
        text(g, i < state.race.next ? '✓' : String(i + 1), mx, my + 5,
          isNext ? 14 : 11, isNext ? '#22303f' : '#fff6e3', 'center', true);
      });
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
  for (const ring of SKY_RINGS) {
    if (state.skyRings.includes(ring.id)) continue;
    const mx = cx + (ring.x - state.player.x) * scale;
    const my = cy + (ring.y - state.player.y) * scale;
    if (Math.hypot(mx - cx, my - cy) > r - 10) continue;
    g.strokeStyle = '#ffbe2e'; g.lineWidth = 2.4;
    g.beginPath(); g.arc(mx, my, 5.5, 0, 7); g.stroke();
  }
  {
    const mx = cx + (state.balloon.x - state.player.x) * scale;
    const my = cy + (state.balloon.y - state.player.y) * scale;
    if (Math.hypot(mx - cx, my - cy) <= r - 12) {
      text(g, '🎈', mx, my + 7, 17, '#fff6e3', 'center');
    }
  }
  // Treasure clues and the race's next pillar, so both hunts read at a glance.
  for (const t of TREASURES) {
    if (state.treasuresDug.includes(t.id) || !state.treasureClues.includes(t.id)) continue;
    const mx = cx + (t.x - state.player.x) * scale;
    const my = cy + (t.y - state.player.y) * scale;
    if (Math.hypot(mx - cx, my - cy) > r - 12) continue;
    g.fillStyle = '#ffbe2e'; g.strokeStyle = '#22303f'; g.lineWidth = 1.8;
    g.beginPath(); g.arc(mx, my, 8, 0, 7); g.fill(); g.stroke();
    text(g, '?', mx, my + 5, 13, '#22303f', 'center', true);
  }
  if (state.race) {
    const target = raceTarget(state.race);
    const mx = cx + (target.x - state.player.x) * scale;
    const my = cy + (target.y - state.player.y) * scale;
    const d = Math.hypot(mx - cx, my - cy);
    const cl = d > r - 18 ? (r - 18) / d : 1;
    text(g, '🏁', cx + (mx - cx) * cl, cy + (my - cy) * cl + 7, 18, '#ffcf5c', 'center');
  }
  const pin = commissionTarget(state);
  if (pin) {
    const mx = cx + (pin.x - state.player.x) * scale;
    const my = cy + (pin.y - state.player.y) * scale;
    const d = Math.hypot(mx - cx, my - cy);
    const cl = d > r - 18 ? (r - 18) / d : 1;
    text(g, '📌', cx + (mx - cx) * cl, cy + (my - cy) * cl + 7, 17, '#ffd166', 'center');
  }
  {
    const mx = cx + (DERBY_BOARD.x - state.player.x) * scale;
    const my = cy + (DERBY_BOARD.y - state.player.y) * scale;
    const d = Math.hypot(mx - cx, my - cy);
    const cl = d > r - 18 ? (r - 18) / d : 1;
    text(g, '🏆', cx + (mx - cx) * cl, cy + (my - cy) * cl + 7, 17, '#ffd166', 'center');
  }
  if (craftsOwned(state) < 6) {
    const mx = cx + (WORKSHOP.x - state.player.x) * scale;
    const my = cy + (WORKSHOP.y - state.player.y) * scale;
    const d = Math.hypot(mx - cx, my - cy);
    const cl = d > r - 18 ? (r - 18) / d : 1;
    text(g, '🔨', cx + (mx - cx) * cl, cy + (my - cy) * cl + 7, 16, '#ffd166', 'center');
  }
  {
    const mx = cx + (GARDEN.x - state.player.x) * scale;
    const my = cy + (GARDEN.y - state.player.y) * scale;
    if (Math.hypot(mx - cx, my - cy) <= r - 12) {
      text(g, '🌻', mx, my + 7, 16, '#ffd166', 'center');
    }
  }
  for (const stone of WAYSTONES) {
    const mx = cx + (stone.x - state.player.x) * scale;
    const my = cy + (stone.y - state.player.y) * scale;
    if (Math.hypot(mx - cx, my - cy) > r - 12) continue;
    g.globalAlpha = isWaystoneLit(state, stone.id) ? 1 : 0.6;
    text(g, '🌀', mx, my + 6, 15, '#ffd166', 'center');
    g.globalAlpha = 1;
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
  // The weather, spelled out where a derby angler plans around it: rain
  // makes fish bite sooner, rare fish rise, and derby points pay ×1.5.
  const weatherLine = state.weather === 'rain'
    ? '🌧️ Rain · fish bite fast · derby ×1.5'
    : state.weather === 'petals'
      ? '🌸 Petals drifting'
      : '☀️ Clear skies';
  let weatherSize = 14;
  g.font = `bold ${weatherSize}px ${FONT}`;
  const weatherW = measuredWidth(g, weatherLine, weatherSize, true);
  if (weatherW > 182) weatherSize = Math.max(10, weatherSize * 182 / weatherW);
  text(g, weatherLine, cx, cy + r + 54, weatherSize,
    state.weather === 'rain' ? '#a0e6ff' : 'rgba(255,246,227,0.85)', 'center', true);
}

export function drawBigMap(g, state, width, height) {
  g.fillStyle = 'rgba(16,24,38,0.88)'; g.fillRect(0, 0, width, height);
  const legend = '⭐ quest   ·   📌 commission   ·   ● landmark   ·   🎣 fishing   ·   🔥 campfire   ·   🎈 balloon   ·   ⭕ ring   ·   ? treasure clue   ·   🏁 race   ·   🏆 derby   ·   🔨 workshop   ·   🌻 garden   ·   🌀 waystone   ·   ➤ you   M / Esc';
  const legendW = measuredWidth(g, legend, 16.5);
  // The one-line legend is wider than the panel on small windows (it spilled
  // past both edges at 800×500): there it wraps to two lines and the map
  // gives up a little height so the panel still fits the window.
  let w = Math.min(width - 140, (height - 204) * (WORLD.width / WORLD.height));
  const twoLine = legendW > w + 36 - 24;
  if (twoLine) w = Math.min(width - 140, (height - 228) * (WORLD.width / WORLD.height));
  const h = w * (WORLD.height / WORLD.width);
  const x = (width - w) / 2, y = (height - h) / 2 + (twoLine ? 10 : 22);
  panel(g, x - 18, y - 64, w + 36, h + (twoLine ? 136 : 112), 20);
  text(g, '🏮  Lantern Vale', width / 2, y - 26, 30, COLOURS.gold, 'center', true);
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, 12); g.clip();
  drawMapContents(g, state, x, y, w, h, true);
  g.restore();
  g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 3;
  g.beginPath(); g.roundRect(x, y, w, h, 12); g.stroke();
  if (twoLine) {
    const legendLines = [
      '⭐ quest   ·   📌 commission   ·   ● landmark   ·   🎣 fishing   ·   🔥 campfire',
      '🎈 balloon · ⭕ ring · ? treasure · 🏁 race · 🏆 derby · 🔨 workshop · 🌻 garden · 🌀 waystone · ➤ you · M/Esc',
    ];
    legendLines.forEach((line, i) => {
      let size = 16.5;
      const lineW = measuredWidth(g, line, size);
      if (lineW > w + 12) {
        size = Math.max(12, size * (w + 12) / lineW);
      }
      text(g, line, width / 2, y + h + 28 + i * 24, size, COLOURS.paper, 'center');
    });
  } else {
    text(g, legend, width / 2, y + h + 30, 16.5, COLOURS.paper, 'center');
  }
}

export function drawStatusBars(g, state, height) {
  panel(g, 18, height - 108, 372, 90);
  let hearts = '';
  for (let i = 0; i < 5; i += 1) hearts += i < state.hearts ? '❤️' : '🖤';
  text(g, hearts, 38, height - 72, 21);
  text(g, `🪙 ${state.coins}`, 196, height - 72, 19, COLOURS.gold, 'left', true);
  text(g, `💎 ${state.shards}/20`, 274, height - 72, 17, '#a0e6ff', 'left', true);
  text(g, `🎣 ${state.fishBag.length}`, 338, height - 72, 17, '#ffd166', 'left', true);
  // Stamina (gold while a campfire meal is quickening your paws).
  g.fillStyle = 'rgba(255,246,227,0.22)';
  g.beginPath(); g.roundRect(38, height - 56, 176, 13, 7); g.fill();
  g.fillStyle = state.mealBuff > 0 ? '#ffbe2e' : '#2ec4b6';
  g.beginPath(); g.roundRect(38, height - 56, 176 * clamp(state.stamina, 0, 1), 13, 7); g.fill();
  const clock = ['🌅 Dawn', '☀️ Day', '🌇 Dusk', '🌙 Night'][Math.floor(((state.dayPhase + 0.125) % 1) * 4)];
  text(g, clock, 224, height - 44, 15.5);
  text(g, `⭕ ${state.skyRings.length}/12`, 298, height - 44, 15.5, COLOURS.gold, 'left', true);
  if (state.mealBuff > 0) {
    text(g, `🍲 ${Math.ceil(state.mealBuff)}s`, 356, height - 44, 14, COLOURS.gold, 'right', true);
  }
}

export function drawControlsHint(g, state, width, height) {
  const lines = state.flying
    ? [`🎈 Festival Balloon · sky rings ${state.skyRings.length}/12`,
       'WASD steer · thread ⭕ rings · G land']
    : state.riding
    ? [`${state.riding.kind === 'boat' ? '⛵' : '🚗'} ${state.riding.name} · ${Math.abs(Math.round(state.riding.speed / 6))} km/h${state.race ? ` · 🏁 ${formatRaceTime(state.race.time)}` : ''}`,
       state.race ? 'W/S drive · A/D steer · Esc / F out cancels'
         : state.riding.kind === 'cart' ? 'W/S drive · A/D steer · F out · E race at 🏁'
         : 'W/S sail · A/D steer · F get out']
    : ['WASD move · Shift sprint · Space flare',
       'E talk/pet/plant · 🌀 · 🌻 R · 📌 · 🔨 · 🏆 · Q · G · B · M'];
  panel(g, width - 348, height - 92, 330, 74);
  lines.forEach((l, i) => {
    // Fit inside the panel with a real margin (330 wide, text capped at
    // 282), counting the emoji safety allowance — the old 306 cap trusted
    // measureText and the second line spilled past both edges.
    let size = 15.5;
    const w = measuredWidth(g, l, size, i === 0);
    if (w > 282) size = Math.max(11.5, size * 282 / w);
    text(g, l, width - 183, height - 58 + i * 27, size, COLOURS.paper, 'center', i === 0);
  });
}

export function drawPrompt(g, label, width, height) {
  if (!label) return;
  // One line normally; two when a fishing bank and an E interaction overlap
  // (the harbour dock sits beside its shrine), so neither hint is hidden.
  const lines = label.split('\n');
  g.font = `bold 19px ${FONT}`;
  const w = Math.min(Math.max(...lines.map((l) => g.measureText(l).width)) + 44, width - 32);
  const h = 46 + (lines.length - 1) * 30;
  const y = height - 168 - (lines.length - 1) * 30;
  panel(g, width / 2 - w / 2, y, w, h, 23);
  lines.forEach((l, i) => text(g, l, width / 2, y + 30 + i * 30, 19, COLOURS.paper, 'center', true));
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
  // A compact title card under the compass, so the scene stays the star.
  text(g, banner.icon, width / 2, 104, 30, COLOURS.paper, 'center');
  g.font = `bold 34px ${FONT}`; g.textAlign = 'center';
  g.strokeStyle = 'rgba(34,48,63,0.85)'; g.lineWidth = 6;
  g.strokeText(banner.title, width / 2, 142);
  g.fillStyle = COLOURS.paper; g.fillText(banner.title, width / 2, 142);
  if (banner.sub) {
    g.font = `bold 17.5px ${FONT}`; g.textAlign = 'center';
    g.strokeStyle = 'rgba(34,48,63,0.85)'; g.lineWidth = 5;
    g.strokeText(banner.sub, width / 2, 168);
    g.fillStyle = COLOURS.gold; g.fillText(banner.sub, width / 2, 168);
  }
  g.restore();
}

/** While a cast is out: a calm waiting card, then a flashing reel-now bar. */
export function drawFishingMeter(g, state, width, height) {
  if (!state.fishing) return;
  const bite = state.fishing.phase === 'bite';
  const label = bite
    ? '❗ A bite — press Q to reel it in!'
    : `🎣 ${state.fishing.spotName}…  Q to reel in early`;
  // Size the card to the measured label: long spot names ("Mirror Lake
  // South Shore") overflowed the old fixed 430px card. On narrow windows
  // the card caps at the window width and the type shrinks to fit instead.
  let size = bite ? 19 : 17.5;
  g.font = `bold ${size}px ${FONT}`;
  const w = clamp(g.measureText(label).width + 56, 430, Math.max(300, width - 32));
  if (g.measureText(label).width > w - 40) {
    size = Math.max(13, size * (w - 40) / g.measureText(label).width);
  }
  const x = width / 2 - w / 2, y = height - 176;
  panel(g, x, y, w, 58, 29);
  if (bite) {
    text(g, label, width / 2, y + 27, size, COLOURS.gold, 'center', true);
    g.fillStyle = 'rgba(255,246,227,0.22)';
    g.beginPath(); g.roundRect(x + 36, y + 38, w - 72, 9, 5); g.fill();
    g.fillStyle = '#ffbe2e';
    g.beginPath();
    // The bar drains over the real window — longer with the Golden Hook.
    const windowSeconds = BITE_WINDOW * (hasCraft(state, 'hook') ? 1.5 : 1);
    g.roundRect(x + 36, y + 38, (w - 72) * clamp(state.fishing.timer / windowSeconds, 0, 1), 9, 5);
    g.fill();
  } else {
    text(g, label, width / 2, y + 36, size, COLOURS.paper, 'center', true);
  }
}

/** The time-trial clock: big time, next pillar and the best to beat. */
export function drawRaceHud(g, state, width) {
  if (!state.race) return;
  const target = raceTarget(state.race);
  const dist = Math.round(Math.hypot(target.x - state.player.x, target.y - state.player.y) / 10);
  const progress = target.finish
    ? '🏁 Final stretch — home to the flags!'
    : `🏁 Checkpoint ${state.race.next + 1}/8 · ${target.name} · ${dist} m`;
  const clock = formatRaceTime(state.race.time);
  const best = `best ${formatRaceTime(state.raceBest)}`;
  g.font = `bold 34px ${FONT}`;
  const clockW = g.measureText(clock).width;
  g.font = `bold 16.5px ${FONT}`;
  const progressW = g.measureText(progress).width;
  const w = clamp(clockW + progressW + 88, 400, Math.max(300, width - 32));
  // Shift right while the first-steps card is up, so the two never overlap.
  const guideUp = state.guideTimer > 0 && !state.guideRewarded;
  const x = guideUp
    ? clamp(width / 2 - w / 2 + 170, 18, Math.max(18, width - w - 18))
    : width / 2 - w / 2;
  const y = 182;
  panel(g, x, y, w, 66, 20);
  text(g, clock, x + 28, y + 44, 34, COLOURS.gold, 'left', true);
  text(g, progress, x + w - 28, y + 30, 16.5, COLOURS.paper, 'right', true);
  text(g, `${best} · Esc / F out cancels`, x + w - 28, y + 54, 14,
    'rgba(255,246,227,0.75)', 'right');
}

/**
 * The derby clock and live leaderboard: time left, your score and combo,
 * all four anglers ranked, and the next medal to chase. Rain is called out
 * because it pays half as much again.
 */
export function drawDerbyHud(g, state, width) {
  const derby = state.derby;
  if (!derby) return;
  const elapsed = DERBY_SECONDS - derby.timeLeft;
  const rows = derbyStandings(derby.score, elapsed);
  const rank = rows.findIndex((r) => r.you) + 1;
  const medal = nextMedal(derby.score);
  const urgent = derby.timeLeft <= 10;
  const w = Math.min(560, Math.max(320, width - 32));
  const guideUp = state.guideTimer > 0 && !state.guideRewarded;
  const x = guideUp
    ? clamp(width / 2 - w / 2 + 170, 18, Math.max(18, width - w - 18))
    : width / 2 - w / 2;
  const y = 182;
  panel(g, x, y, w, 92, 20);
  text(g, `🏆 ${formatDerbyTime(derby.timeLeft)}`, x + 26, y + 44, 32,
    urgent ? '#ef7aa0' : COLOURS.gold, 'left', true);
  text(g, `${derby.score} pts · #${rank} of 4`, x + w - 26, y + 32, 19,
    COLOURS.paper, 'right', true);
  const chase = medal
    ? `${medal.score - derby.score} to ${medal.icon} ${medal.name}`
    : '🥇 gold score reached!';
  text(g, `${derby.catches} fish · combo ×${derby.combo} · ${chase}` +
    `${state.weather === 'rain' ? ' · 🌧️ ×1.5' : ''} · Esc calls off`,
    x + w - 26, y + 56, 13.5, 'rgba(255,246,227,0.8)', 'right');
  // The four anglers in rank order, you in gold.
  const board = rows.map((r, i) =>
    `${i + 1}. ${r.icon} ${r.you ? 'You' : r.name.split(' ')[0]} ${r.score}`).join('   ');
  let boardSize = 15;
  g.font = `bold ${boardSize}px ${FONT}`;
  const boardW = measuredWidth(g, board, boardSize, true);
  if (boardW > w - 44) boardSize = Math.max(11, boardSize * (w - 44) / boardW);
  text(g, board, x + w / 2, y + 80, boardSize, '#ffd166', 'center', true);
}

/** The catch card: species, rarity and whether the journal just grew. */
export function drawCatchCard(g, state, width, height) {
  const card = state.catchCard;
  if (!card || card.life <= 0) return;
  const alpha = clamp(card.life, 0, 1);
  g.save(); g.globalAlpha = alpha;
  // Size the card to the measured text: the fixed 470px card let the longest
  // subtitles spill past its right edge ("…quickened for 45s", the fishing
  // card's 🔥). The card widens to fit, capped by the window; only if the
  // window itself is too narrow does the type shrink instead.
  g.font = `bold 23px ${FONT}`;
  const titleW = g.measureText(card.title).width;
  g.font = `16.5px ${FONT}`;
  const subW = g.measureText(card.sub).width;
  const textW = Math.max(titleW, subW);
  const w = clamp(108 + textW + 28, 470, Math.max(300, width - 32));
  const scale = Math.min(1, (w - 108 - 24) / textW);
  const x = width / 2 - w / 2, y = height - 308;
  panel(g, x, y, w, 104, 20);
  text(g, card.icon, x + 58, y + 70, 52, COLOURS.paper, 'center');
  text(g, card.title, x + 108, y + 42, 23 * scale, COLOURS.gold, 'left', true);
  text(g, card.sub, x + 108, y + 74, 16.5 * scale, COLOURS.paper, 'left');
  g.restore();
}

/**
 * The Lantern Workshop panel: six permanent upgrades and the repeatable
 * tonic, each row a button (keys 1–7 craft too). Owned rows tick green,
 * affordable rows glow gold, and the note line reports every craft or
 * refusal — coins are only ever spent on a craft that happened.
 */
export function drawWorkshop(g, state, width, height, mouse) {
  g.fillStyle = 'rgba(16,24,38,0.62)'; g.fillRect(0, 0, width, height);
  // 760×600 design size scaled as one piece on small windows, like the
  // journal; returned buttons are mapped back to screen coordinates.
  const scale = Math.min(1, (width - 40) / 760, (height - 40) / 600);
  const vmx = 380 + (mouse.x - width / 2) / scale;
  const vmy = 300 + (mouse.y - height / 2) / scale;
  g.save();
  g.translate(width / 2, height / 2); g.scale(scale, scale); g.translate(-380, -300);
  panel(g, 0, 0, 760, 600, 22);
  text(g, '🔨  The Lantern Workshop', 380, 52, 32, COLOURS.gold, 'center', true);
  text(g, `Spend the vale's coins on gear that stays with you · 🪙 ${state.coins} · upgrades ${craftsOwned(state)}/6`,
    380, 84, 16.5, COLOURS.paper, 'center');
  const buttons = [];
  CRAFTS.forEach((craft, i) => {
    const y = 96 + i * 58;
    const owned = !craft.repeatable && hasCraft(state, craft.id);
    const afford = state.coins >= craft.price;
    const hot = vmx >= 36 && vmx <= 724 && vmy >= y && vmy <= y + 50;
    g.fillStyle = owned ? 'rgba(90,200,140,0.16)'
      : hot && afford ? 'rgba(255,207,92,0.22)' : 'rgba(255,246,227,0.07)';
    g.strokeStyle = owned ? 'rgba(90,200,140,0.65)'
      : afford ? COLOURS.panelEdge : 'rgba(255,246,227,0.22)';
    g.lineWidth = hot && afford && !owned ? 3 : 1.8;
    g.beginPath(); g.roundRect(36, y, 688, 50, 14); g.fill(); g.stroke();
    text(g, owned ? '✅' : craft.icon, 78, y + 36, 29, COLOURS.paper, 'center');
    text(g, `${i + 1}. ${craft.name}`, 112, y + 22, 18.5,
      owned ? '#9fe8bb' : COLOURS.paper, 'left', true);
    text(g, craft.detail, 112, y + 42, 14.5, 'rgba(255,246,227,0.78)', 'left');
    text(g, owned ? 'Crafted' : `${craft.price} 🪙`, 700, y + 33, 19,
      owned ? '#9fe8bb' : afford ? COLOURS.gold : 'rgba(255,246,227,0.45)',
      'right', true);
    buttons.push({ x: 36, y, w: 688, h: 50, label: `craft:${craft.id}` });
  });
  let noteSize = 15.5;
  const note = state.workshopNote || 'Keys 1–7 or click a row to craft. Esc to step away.';
  g.font = `bold ${noteSize}px ${FONT}`;
  const noteW = measuredWidth(g, note, noteSize, true);
  if (noteW > 688) noteSize = Math.max(11.5, noteSize * 688 / noteW);
  text(g, note, 380, 96 + CRAFTS.length * 58 + 24, noteSize, '#ffd166', 'center', true);
  const by = 96 + CRAFTS.length * 58 + 38;
  const closeHot = vmx >= 280 && vmx <= 480 && vmy >= by && vmy <= by + 40;
  const close = button(g, 280, by, 200, 40, 'Step away', closeHot);
  buttons.push({ ...close, label: 'workshop-close' });
  g.restore();
  return buttons.map((b) => ({
    ...b,
    x: width / 2 + (b.x - 380) * scale,
    y: height / 2 + (b.y - 300) * scale,
    w: b.w * scale, h: b.h * scale,
  }));
}

/**
 * The waystone travel panel: the eight landmark lanterns, lit ones open
 * as doors (keys 1–8 or click), the one you stand at marked, sleeping
 * ones grey — they must be reached and lit before they will carry you.
 */
export function drawWaystones(g, state, width, height, mouse) {
  g.fillStyle = 'rgba(16,24,38,0.62)'; g.fillRect(0, 0, width, height);
  const scale = Math.min(1, (width - 40) / 760, (height - 40) / 640);
  const vmx = 380 + (mouse.x - width / 2) / scale;
  const vmy = 320 + (mouse.y - height / 2) / scale;
  g.save();
  g.translate(width / 2, height / 2); g.scale(scale, scale); g.translate(-380, -320);
  panel(g, 0, 0, 760, 640, 22);
  text(g, '🌀  Waystone Lanterns', 380, 52, 32, COLOURS.gold, 'center', true);
  text(g, `Step from this lantern to any other you have lit · ${waystonesLitCount(state)}/8 lit · ${state.waystoneTravels || 0} journeys`,
    380, 84, 16.5, COLOURS.paper, 'center');
  const buttons = [];
  WAYSTONES.forEach((stone, i) => {
    const y = 96 + i * 56;
    const lit = isWaystoneLit(state, stone.id);
    const here = state.waystoneOpen === stone.id;
    const open = lit && !here;
    const hot = vmx >= 36 && vmx <= 724 && vmy >= y && vmy <= y + 48;
    g.fillStyle = here ? 'rgba(255,207,92,0.2)'
      : hot && open ? 'rgba(255,207,92,0.22)' : 'rgba(255,246,227,0.07)';
    g.strokeStyle = here ? COLOURS.panelEdge
      : open ? COLOURS.panelEdge : 'rgba(255,246,227,0.22)';
    g.lineWidth = hot && open ? 3 : 1.8;
    g.beginPath(); g.roundRect(36, y, 688, 48, 14); g.fill(); g.stroke();
    g.globalAlpha = lit ? 1 : 0.5;
    text(g, here ? '📍' : lit ? '🌀' : '💤', 78, y + 34, 27, COLOURS.paper, 'center');
    text(g, `${i + 1}. ${stone.icon} ${stone.name}`, 112, y + 21, 18.5,
      lit ? COLOURS.paper : 'rgba(255,246,227,0.55)', 'left', true);
    text(g, lit ? stone.note : `${stone.note} — reach it and press E to light it`,
      112, y + 40, 14.5, 'rgba(255,246,227,0.78)', 'left');
    g.globalAlpha = 1;
    text(g, here ? 'You are here' : lit ? 'Travel ▸' : 'Sleeping', 700, y + 31, 17,
      here ? COLOURS.gold : lit ? '#9fe8bb' : 'rgba(255,246,227,0.45)',
      'right', true);
    buttons.push({ x: 36, y, w: 688, h: 48, label: `waystone:${stone.id}` });
  });
  let noteSize = 15.5;
  const note = state.waystoneNote ||
    'Keys 1–8 or click a lit lantern to travel. Esc to step away.';
  g.font = `bold ${noteSize}px ${FONT}`;
  const noteW = measuredWidth(g, note, noteSize, true);
  if (noteW > 688) noteSize = Math.max(11.5, noteSize * 688 / noteW);
  text(g, note, 380, 96 + WAYSTONES.length * 56 + 22, noteSize, '#ffd166', 'center', true);
  const by = 96 + WAYSTONES.length * 56 + 34;
  const closeHot = vmx >= 280 && vmx <= 480 && vmy >= by && vmy <= by + 40;
  const close = button(g, 280, by, 200, 40, 'Step away', closeHot);
  buttons.push({ ...close, label: 'waystone-close' });
  g.restore();
  return buttons.map((b) => ({
    ...b,
    x: width / 2 + (b.x - 380) * scale,
    y: height / 2 + (b.y - 320) * scale,
    w: b.w * scale, h: b.h * scale,
  }));
}

/** The keeper's journal (B): fish codex on the left, achievements right. */
export function drawJournal(g, state, width, height) {
  g.fillStyle = 'rgba(16,24,38,0.78)'; g.fillRect(0, 0, width, height);
  // Drawn at its 920×620 design size, scaled down as one piece on small
  // windows — shrinking only the panel used to crop the honours column,
  // the bottom fish cards and the footer. At 1280×720 the scale is 1.
  const scale = Math.min(1, (width - 40) / 920, (height - 40) / 620);
  g.save();
  g.translate(width / 2, height / 2); g.scale(scale, scale); g.translate(-460, -310);
  const w = 920, h = 620, x = 0, y = 0;
  panel(g, x, y, w, h, 22);
  text(g, '📖  The Keeper’s Journal', w / 2, y + 48, 30, COLOURS.gold, 'center', true);
  const journalStats = `🎣 ${state.fishTotal} caught · 📖 ${speciesKnown(state)}/8 species · ` +
    `⭕ rings ${state.skyRings.length}/12 · 💰 treasure ${state.treasuresDug.length}/10 · ` +
    `📌 commissions ${state.commissionsDone.length}/6 · 🔨 crafts ${craftsOwned(state)}/6 · 🏁 best ${formatRaceTime(state.raceBest)} · ` +
    `🏆 derby best ${state.derbyBest ?? '—'}${state.derbyWins ? ` · wins ${state.derbyWins}` : ''} · 🌻 harvests ${state.cropsHarvested || 0} · 🌀 waystones ${waystonesLitCount(state)}/8`;
  let statsSize = 16;
  g.font = `${statsSize}px ${FONT}`;
  const statsW = measuredWidth(g, journalStats, statsSize);
  if (statsW > w - 110) statsSize = Math.max(11, statsSize * (w - 110) / statsW);
  text(g, journalStats, w / 2, y + 80, statsSize, COLOURS.paper, 'center');
  // Fish codex: two columns of four.
  text(g, 'Fish of the Vale', x + 40, y + 122, 20, COLOURS.gold, 'left', true);
  FISH_SPECIES.forEach((s, i) => {
    const col = Math.floor(i / 4), row = i % 4;
    const cx = x + 40 + col * 268, cy = y + 142 + row * 96;
    const count = state.fishCodex[s.id] || 0;
    g.fillStyle = count ? 'rgba(255,246,227,0.1)' : 'rgba(255,246,227,0.04)';
    g.beginPath(); g.roundRect(cx, cy, 252, 84, 14); g.fill();
    text(g, count ? s.icon : '❔', cx + 34, cy + 54, 34, COLOURS.paper, 'center');
    text(g, count ? s.name : 'Undiscovered', cx + 66, cy + 32, 16.5,
      count ? COLOURS.paper : 'rgba(255,246,227,0.55)', 'left', true);
    text(g, count ? `${s.rarity} · 🪙${s.value} · ×${count}` : s.rarity,
      cx + 66, cy + 54, 14.5, s.colour, 'left', true);
    text(g, s.hint, cx + 66, cy + 74, 13.5, 'rgba(255,246,227,0.75)', 'left');
  });
  // Achievements.
  const ax = x + 592;
  text(g, 'Vale Honours', ax, y + 122, 20, COLOURS.gold, 'left', true);
  // Twenty-four honours share the column the fourteen used to fill.
  const honourStep = Math.min(32.5, 452 / ACHIEVEMENTS.length);
  ACHIEVEMENTS.forEach((a, i) => {
    const cy = y + 138 + i * honourStep;
    const done = state.achievements.includes(a.id);
    // With twenty-four honours the rows are ~19px tall, so the name and its
    // detail shrink a notch to keep clear air between entries.
    const tight = honourStep < 28;
    text(g, done ? '✅' : a.icon, ax + 14, cy, tight ? 12 : 15.5, COLOURS.paper, 'center');
    text(g, a.name, ax + 40, cy - (tight ? 4 : 3), tight ? 11.5 : 14.5,
      done ? COLOURS.gold : COLOURS.paper, 'left', true);
    let detailSize = tight ? 8.8 : 11.5;
    const detail = `${a.detail} · 🪙${a.reward}`;
    const detailW = measuredWidth(g, detail, detailSize);
    if (detailW > 252) {
      detailSize = Math.max(8, detailSize * 252 / detailW);
    }
    text(g, detail, ax + 40, cy + (tight ? 6.5 : 12), detailSize,
      'rgba(255,246,227,0.75)', 'left');
  });
  // Footer fits the panel like the stats line above it: measured with the
  // emoji allowance and shrunk to the panel width, never spilling past
  // its edges at a fixed size.
  const journalFooter = '🐱 Miso sniffs out 💰 treasure · 📌 commissions · 🔨 workshop · 🌻 garden (E plant · R seed) · 🌀 waystones (E light · E travel) · 🏁 trial · 🏆 derby · B / Esc';
  let footerSize = 15;
  const footerW = measuredWidth(g, journalFooter, footerSize);
  if (footerW > w - 48) footerSize = Math.max(11.5, footerSize * (w - 48) / footerW);
  text(g, journalFooter, w / 2, y + h - 24, footerSize,
    'rgba(255,246,227,0.85)', 'center');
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
    const glow = g.createRadialGradient(x, y, 2, x, y, 30);
    glow.addColorStop(0, 'rgba(255,190,90,0.5)'); glow.addColorStop(1, 'rgba(255,190,90,0)');
    g.fillStyle = glow; g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill();
    g.fillStyle = ['#ffb347', '#ef7aa0', '#ffd166', '#2ec4b6'][i % 4];
    g.beginPath(); g.ellipse(x, y, 10, 13, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(160,70,40,0.55)'; g.lineWidth = 1.6;
    g.beginPath(); g.ellipse(x, y, 5, 13, 0, 0, 7); g.stroke();
  }
  // The title block compresses on short windows so the chips never land
  // on the Begin button, and the subtitles shrink to the window width.
  const k = clamp(height / 720, 0.7, 1);
  const top = height * 0.2;
  const fitSize = (str, size, bold) => {
    g.font = `${bold ? 'bold ' : ''}${size}px ${FONT}`;
    const w = g.measureText(str).width;
    return w > width - 40 ? Math.max(12, size * (width - 40) / w) : size;
  };
  text(g, '🏮', width / 2, top, 54 * k, COLOURS.paper, 'center');
  g.font = `bold ${76 * k}px ${FONT}`; g.textAlign = 'center';
  g.strokeStyle = 'rgba(34,48,63,0.9)'; g.lineWidth = 12 * k;
  g.strokeText('LANTERN VALE', width / 2, top + 82 * k);
  g.fillStyle = '#fff6e3'; g.fillText('LANTERN VALE', width / 2, top + 82 * k);
  const sub1 = 'An open world of villages, a lake, a lighthouse and one dark festival to relight';
  text(g, sub1, width / 2, top + 124 * k, fitSize(sub1, 20 * k, true), COLOURS.gold, 'center', true);
  const sub2 = 'Cross it on foot, by cart, by boat or by balloon — with Miso the cat at your heels, sniffing out buried treasure.';
  text(g, sub2, width / 2, top + 154 * k, fitSize(sub2, 17.5 * k, false), COLOURS.paper, 'center');
  // Feature chips: the whole game's contents at a glance, before Begin.
  const chips = ['📜 6 quest chapters', '🎈 balloon + 12 sky rings', '🎣 8 fish to journal',
    '🐱 Miso + 10 treasures', '🏁 cart time trial', '📌 commissions + 🎆 fireworks',
    '🏆 fishing derby', '🔨 lantern workshop', '🌻 keeper’s garden',
    '🌀 8 waystone lanterns'];
  g.font = `bold 15px ${FONT}`;
  const chipWs = chips.map((c) => g.measureText(c).width + 30);
  const chipsTotal = chipWs.reduce((a, b) => a + b, 0) + (chips.length - 1) * 10;
  let chipX = width / 2 - chipsTotal / 2;
  const chipY = height * 0.2 + 178 * k;
  const chipScale = Math.min(1, (width - 32) / chipsTotal);
  g.save();
  g.translate(width / 2, chipY + 17); g.scale(chipScale, chipScale);
  g.translate(-width / 2, -(chipY + 17));
  chips.forEach((chip, i) => {
    g.fillStyle = 'rgba(24,34,48,0.72)';
    g.strokeStyle = COLOURS.panelEdge; g.lineWidth = 1.6;
    g.beginPath(); g.roundRect(chipX, chipY, chipWs[i], 34, 17); g.fill(); g.stroke();
    text(g, chip, chipX + chipWs[i] / 2, chipY + 22, 15, COLOURS.paper, 'center', true);
    chipX += chipWs[i] + 10;
  });
  g.restore();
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
  text(g, 'WASD move · E talk / pet Miso / dig · F ride · G balloon · Q fish · B journal · M map · Space flare',
    width / 2, height - 34, 16, 'rgba(255,246,227,0.85)', 'center');
  return buttons;
}

export function drawHelp(g, width, height, mouse) {
  g.fillStyle = 'rgba(16,24,38,0.82)'; g.fillRect(0, 0, width, height);
  // Same treatment as the journal: 840×600 design size scaled down as one
  // piece on small windows (scale is 1 at 1280×720), so the title and the
  // Back button are never cropped. The returned button is mapped back to
  // real screen coordinates for hit-testing.
  const scale = Math.min(1, (width - 40) / 840, (height - 40) / 600);
  const vmx = 420 + (mouse.x - width / 2) / scale;
  const vmy = 300 + (mouse.y - height / 2) / scale;
  g.save();
  g.translate(width / 2, height / 2); g.scale(scale, scale); g.translate(-420, -300);
  panel(g, 0, 0, 840, 600, 22);
  text(g, 'How to play', 420, 62, 36, COLOURS.gold, 'center', true);
  const rows = [
    ['W A S D / arrows', 'Walk the valley (the camera follows you)'],
    ['Shift', 'Sprint — watch the teal stamina bar'],
    ['E', 'Talk, light shrines, hand in quests, cook at 🔥'],
    ['E beside 🐱 Miso', 'Pet your companion cat — she sniffs out 💎 shards & 💰 treasure'],
    ['E at a 💰 mound / 🏁 flags', 'Dig up treasure / start the trial from a cart (hopping out cancels)'],
    ['E at the 📌 notice board', 'Take a village commission — finish all 6 for 🎆 fireworks'],
    ['E at the 🏆 derby board', '90-second fishing derby vs Pip, June & Rosa — rain pays ×1.5'],
    ['E at the 🔨 workshop', 'Spend coins on 6 permanent upgrades + a festival tonic (keys 1–7)'],
    ['E at a 🌻 garden bed', 'Plant, water, harvest when ripe — R cycles 🍓 🎃 🍈; rain waters'],
    ['E at a 🌀 waystone', 'Light it, then travel between lit waystones (keys 1–8)'],
    ['F', 'Get in / out of the lantern cart or the firefly boat'],
    ['G', 'Ride / land the 🎈 festival balloon — thread the ⭕ sky rings'],
    ['W S + A D in a vehicle', 'Drive and steer; roads are faster than grass'],
    ['Space', 'Lantern flare — scatters shadow wisps after dark'],
    ['Q', 'Fish at a 🎣 bank: cast, wait for the !, press Q to reel'],
    ['C', 'Cook a fish at a 🔥 campfire — heals, quickens paws'],
    ['B', 'Keeper’s journal: fish codex and vale honours'],
    ['M', 'Full valley map: landmarks, 🎣 banks, 🔥 fires, 🎈, ⭕, ? treasure, 🏁, 📌, 🏆, 🔨, 🌻, 🌀'],
    ['P / Esc', 'Pause (Esc calls off a trial or derby)        H  this help        N  mute'],
    ['Mouse', 'Menus and dialogue'],
  ];
  rows.forEach(([key, what], i) => {
    const y = 92 + i * 20;
    // Both columns fit with the emoji safety allowance and a margin inside
    // the 840-wide panel (the M row's emoji line used to run past its edge).
    let keySize = 16.5;
    const keyW = measuredWidth(g, key, keySize, true);
    if (keyW > 268) keySize = Math.max(12, keySize * 268 / keyW);
    text(g, key, 40, y, keySize, COLOURS.gold, 'left', true);
    let whatSize = 16.5;
    const whatW = measuredWidth(g, what, whatSize);
    if (whatW > 448) whatSize = Math.max(12.5, whatSize * 448 / whatW);
    text(g, what, 328, y, whatSize);
  });
  const footer = 'Relight the shrines, run the board’s commissions, beat your cart-trial best — the Golden Lanternfish rises at dusk.';
  let footerSize = 15.5;
  g.font = `${footerSize}px ${FONT}`;
  if (g.measureText(footer).width > 780) {
    footerSize = Math.max(12, footerSize * 780 / g.measureText(footer).width);
  }
  text(g, footer, 420, 504, footerSize, COLOURS.paper, 'center');
  const bx = 280, by = 528;
  const hot = vmx >= bx && vmx <= bx + 280 && vmy >= by && vmy <= by + 52;
  const back = button(g, bx, by, 280, 52, 'Back', hot);
  g.restore();
  return [{
    ...back,
    x: width / 2 + (back.x - 420) * scale,
    y: height / 2 + (back.y - 300) * scale,
    w: back.w * scale, h: back.h * scale,
  }];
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
    `🎣  Fish species in the journal: ${speciesKnown(state)} / 8  (${state.fishTotal} caught)`,
    `🗺️  Landmarks discovered: ${state.discovered.length} / ${LANDMARKS.length}`,
    `⭕  Sky rings threaded: ${state.skyRings.length} / 12`,
    `💰  Treasure dug up: ${state.treasuresDug.length} / 10   ·   🏁  Cart trial best: ${formatRaceTime(state.raceBest)}`,
    `📌  Notice-board commissions: ${state.commissionsDone.length} / 6   ·   🔨  Workshop crafts: ${craftsOwned(state)} / 6`,
    `🏆  Fishing derby best: ${state.derbyBest ?? '—'} pts · wins ${state.derbyWins} · 🥇${state.derbyMedals.gold} 🥈${state.derbyMedals.silver} 🥉${state.derbyMedals.bronze}`,
    `🌀  Waystone lanterns lit: ${waystonesLitCount(state)} / 8   ·   🌻  Garden harvests: ${state.cropsHarvested || 0}`,
    `⏱️  Journey time: ${mins}m ${String(secs).padStart(2, '0')}s`,
  ];
  stats.forEach((s, i) => text(g, s, width / 2, height / 2 - 48 + i * 23, 18, COLOURS.paper, 'center', true));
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
