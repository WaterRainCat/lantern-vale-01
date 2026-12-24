// The story: a six-chapter main quest chain across the valley, plus star shards
// to gather anywhere. Each chapter names where the gold route should lead.
export const CHAPTERS = [
  { title: 'Chapter 1 · The Elder’s Request', giver: 'elder',
    objective: 'Talk to Elder Maro in Lantern Village', target: [628, 1462], reward: 20 },
  { title: 'Chapter 2 · Fireflies for the Festival', giver: 'elder',
    objective: 'Gather 5 festival fireflies in Pinewood Hollow', target: [610, 700],
    need: 'fireflies', count: 5, reward: 40 },
  { title: 'Chapter 3 · A Parcel for the Lighthouse', giver: 'elder',
    objective: 'Carry the parcel across the lake bridge to Keeper June', target: [2330, 900],
    reward: 60 },
  { title: 'Chapter 4 · The Stopped Windmill', giver: 'miller',
    objective: 'Find 3 lost gears around Windmill Fields', target: [1180, 2010],
    need: 'gears', count: 3, reward: 80 },
  { title: 'Chapter 5 · Relight the Three Shrines', giver: 'elder',
    objective: 'Light the shrine lanterns: Sakura, Ember Ridge, Firefly Harbour',
    target: [2640, 1640], need: 'shrines', count: 3, reward: 120 },
  { title: 'Chapter 6 · The Lantern Festival', giver: 'elder',
    objective: 'Return to Elder Maro and begin the festival', target: [628, 1462], reward: 200 },
];

export const SHRINES = [
  { id: 'sakura', name: 'Sakura Shrine', x: 2640, y: 1640 },
  { id: 'ridge', name: 'Ember Ridge Shrine', x: 2810, y: 500 },
  { id: 'harbour', name: 'Firefly Harbour Shrine', x: 2060, y: 2210 },
];

export const FIREFLY_SPOTS = [[520, 620], [700, 560], [460, 800], [760, 820], [610, 880], [380, 640]];
export const GEAR_SPOTS = [[1010, 1880], [1370, 1900], [1180, 2220], [950, 2130]];
export const SHARD_SPOTS = [
  [300, 300], [1500, 260], [2380, 700], [3020, 900], [2640, 1500], [2060, 2350],
  [1180, 1850], [610, 540], [1760, 960], [700, 1080], [3200, 2100], [240, 2100],
  [1520, 1620], [2810, 430], [1040, 1780], [2330, 1100], [420, 1250], [2900, 1300],
  [1760, 1420], [900, 300],
];

export function chapterProgress(state) {
  const chapter = CHAPTERS[state.chapter];
  if (!chapter) return '';
  if (chapter.need === 'fireflies') return ` (${Math.min(state.fireflies, 5)}/5)`;
  if (chapter.need === 'gears') return ` (${Math.min(state.gears, 3)}/3)`;
  if (chapter.need === 'shrines') return ` (${state.shrinesLit.length}/3)`;
  return '';
}

/** Where the route marker should point right now. */
export function objectiveTarget(state) {
  const chapter = CHAPTERS[state.chapter];
  if (!chapter) return null;
  if (chapter.need === 'shrines') {
    const next = SHRINES.find((s) => !state.shrinesLit.includes(s.id));
    if (next) return [next.x, next.y];
  }
  if (chapter.need === 'fireflies' && state.fireflies >= 5) return [628, 1462];
  if (chapter.need === 'gears' && state.gears >= 3) return [1180, 2010];
  return chapter.target;
}

export function objectiveText(state) {
  const chapter = CHAPTERS[state.chapter];
  if (!chapter) return 'Free roam: gather star shards and enjoy the valley';
  if (chapter.need === 'fireflies' && state.fireflies >= 5) return 'Bring the fireflies back to Elder Maro';
  if (chapter.need === 'gears' && state.gears >= 3) return 'Give the gears to Miller Bram at the windmill';
  return chapter.objective + chapterProgress(state);
}
