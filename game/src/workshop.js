// The Lantern Workshop: a workbench south-east of the village plaza where
// the coins the vale pays out finally get spent. Six permanent crafts, each
// sharpening a system the keeper already uses — paws, lantern, hook, satchel,
// cart and balloon — plus a festival tonic you can buy again whenever the
// road has been unkind. Prices are tuned against the vale's income: a derby
// purse, a time-trial finish or a couple of commissions buys the first craft,
// and the whole bench costs about what a thorough keeper earns.
export const WORKSHOP = { x: 880, y: 1765, name: 'Lantern Workshop' };
export const WORKSHOP_RADIUS = 132;

export const CRAFTS = [
  { id: 'boots', icon: '👟', name: 'Swift Paw Boots', price: 120,
    detail: 'Walk & sprint 12% faster, everywhere',
    done: 'Your paws feel spring-loaded. +12% speed on foot.' },
  { id: 'lantern', icon: '🏮', name: 'Bright Festival Lantern', price: 150,
    detail: 'Flare reaches 60% farther, recharges faster',
    done: 'The new lantern throws light across the whole lane.' },
  { id: 'hook', icon: '🎣', name: 'Golden Hook', price: 180,
    detail: 'Bites stay hooked longer · fish bounty +50%',
    done: 'Fish linger on the golden hook — and pay half as much again.' },
  { id: 'satchel', icon: '🎒', name: "Keeper's Satchel", price: 160,
    detail: 'Sprint drains half the stamina · meals last 90s',
    done: 'Snacks, spare string, room to spare. Meals last twice as long.' },
  { id: 'gears', icon: '⚙️', name: 'Polished Cart Gears', price: 200,
    detail: 'Lantern cart 15% faster, keener off the line',
    done: 'The cart hums. Time-trial keepers, take note.' },
  { id: 'silk', icon: '🎈', name: 'Balloon Silk & Rigging', price: 220,
    detail: 'Festival balloon steers 18% faster',
    done: 'New silk catches every breeze over the vale.' },
  { id: 'tonic', icon: '🧪', name: 'Festival Tonic', price: 40, repeatable: true,
    detail: 'Drink now: hearts & stamina full, paws quick 60s',
    done: 'Warm, fizzy, faintly of sakura. You feel brand new.' },
];

export const PERMANENT_CRAFTS = CRAFTS.filter((c) => !c.repeatable);

export function craftById(id) {
  return CRAFTS.find((c) => c.id === id) || null;
}
export function hasCraft(state, id) {
  return Array.isArray(state.crafts) && state.crafts.includes(id);
}
export function craftsOwned(state) {
  return PERMANENT_CRAFTS.filter((c) => hasCraft(state, c.id)).length;
}
/** The next craft the keeper can actually afford, for hints and the tracker. */
export function nextAffordableCraft(state) {
  return PERMANENT_CRAFTS.find((c) => !hasCraft(state, c.id) && state.coins >= c.price)
    || null;
}
