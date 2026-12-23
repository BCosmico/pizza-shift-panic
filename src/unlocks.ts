/** How an item is earned instead of bought. Daily medals will use `stamps`. */
export type Unlock = { rank: number } | { stamps: number };
/** Price 0 without `unlock` means starter. Items with `unlock` cannot be bought. */
export interface CatalogItem { id: string; name: string; price: number; color: string; trim?: string; unlock?: Unlock }

export const isStarter = (item: CatalogItem) => !item.price && !item.unlock;
/** Whether `rank` completed courier ranks grant this earned item. Stamp items are not granted yet. */
export const earnedAt = (item: CatalogItem, rank: number) =>
  !!item.unlock && 'rank' in item.unlock && rank >= item.unlock.rank;

export const paints: CatalogItem[] = [
  { id: 'red', name: 'Marinara', price: 0, color: '#cc403e' },
  { id: 'mint', name: 'Fresh Mint', price: 250, color: '#36dbac' },
  { id: 'blue', name: 'Blue Rush', price: 500, color: '#4685fc' },
  { id: 'taxi', name: 'Taxi Cab', price: 1000, color: '#ffb524' },
  { id: 'grape', name: 'Grape Soda', price: 1500, color: '#a376fa' },
  { id: 'neon', name: 'Neon Nights', price: 2000, color: '#ff499b' },
  { id: 'ice', name: 'Ice Pop', price: 3000, color: '#99edff' },
  { id: 'gold', name: 'Gold Rush', price: 5000, color: '#ffe06e' },
  { id: 'black', name: 'Midnight Special', price: 10000, color: '#434864' },
  // Placeholder name and color until the owner picks the art (Courier Tickets T2). The id is stable.
  { id: 'rank5', name: 'Courier Paint', price: 0, color: '#f4efe2', unlock: { rank: 5 } },
];

export const catalog: {
  paint: CatalogItem[];
  helmet: CatalogItem[];
  box: (CatalogItem & { trim: string })[];
  jacket: CatalogItem[];
} = {
  paint: paints,
  helmet: [
    { id: 'plain', name: 'Original helmet', price: 0, color: '#318a90' },
    { id: 'checker', name: 'Checker Stripe', price: 350, color: '#ffcb44' },
    { id: 'hotrod', name: 'Hot Rod', price: 900, color: '#ef3935' },
    // Placeholder name and color until the owner picks the art. The id is stable.
    { id: 'rank3', name: 'Courier Helmet', price: 0, color: '#8f7cf0', unlock: { rank: 3 } },
  ],
  box: [
    { id: 'kraft', name: 'Original box', price: 0, color: '#ffe6a5', trim: '#e8bc78' },
    { id: 'pizzeria', name: 'Pizzeria Special', price: 500, color: '#f54441', trim: '#32b47e' },
    { id: 'midnight', name: 'Midnight Neon', price: 1200, color: '#542390', trim: '#39ffec' },
  ],
  jacket: [
    { id: 'slice', name: 'Pizza Slice', price: 0, color: '#ffc247' },
    { id: 'flame', name: 'Flame', price: 0, color: '#ff6a2b', unlock: { rank: 1 } },
    { id: 'bolt', name: 'Lightning Bolt', price: 0, color: '#ffe14d', unlock: { rank: 2 } },
    { id: 'crown', name: 'Crown', price: 0, color: '#ffd35c', unlock: { rank: 4 } },
  ],
};

export type Slot = keyof typeof catalog;
export type Gear = Record<Exclude<Slot, 'paint'>, { owned: string[]; equipped: string }>;

/** The item unlocked by reaching `rank`, if any. */
export function rankItem(rank: number): { slot: Slot; item: CatalogItem } | undefined {
  for (const slot of Object.keys(catalog) as Slot[]) {
    const item = catalog[slot].find(i => i.unlock && 'rank' in i.unlock && i.unlock.rank === rank);
    if (item) return { slot, item };
  }
}

export function nextPaint(owned: string[], balance: number, gear?: Gear) {
  // Earned items are never for sale, so they are neither suggested nor needed for a full collection.
  const forSale = (items: CatalogItem[], have: string[]) => items.filter(item => !item.unlock && !have.includes(item.id));
  const available = forSale(paints, owned);
  if (gear) for (const slot of ['helmet', 'box'] as const) {
    available.push(...forSale(catalog[slot], gear[slot].owned));
  }
  // Stable sort gives paints priority over boxes at the same price.
  const next = available.sort((a, b) => a.price - b.price)[0];
  if (!next) return gear ? 'Garage collection complete!' : 'All paints collected!';
  return next.price > balance ? next.name + ' · ' + (next.price - balance) + ' more tips'
    : next.name + ' · Ready to buy';
}

export const dailyGoal = 5;
export const dailyReward = 500;
export function challenge(date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  const key = 'v1-' + day;
  let seed = 2166136261;
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return { day, key, seed: seed >>> 0 };
}
export type Challenge = ReturnType<typeof challenge>;
export type DailyRecord = { score: number; pizzas: number; won: boolean };
