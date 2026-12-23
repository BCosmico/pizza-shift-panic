/** How an item is earned instead of bought. */
export type Unlock = { rank: number } | { stamps: number };
/** Price 0 without `unlock` means starter. Items with `unlock` cannot be bought. */
export interface CatalogItem { id: string; name: string; price: number; color: string; trim?: string; unlock?: Unlock }

export const isStarter = (item: CatalogItem) => !item.price && !item.unlock;
/** Whether the courier rank or the daily stamps grant this earned item. */
export const earnedAt = (item: CatalogItem, earned: { rank: number; stamps: number }) => !!item.unlock
  && ('rank' in item.unlock ? earned.rank >= item.unlock.rank : earned.stamps >= item.unlock.stamps);

export const dailyGoal = 5;
export const dailyReward = 500;
export type Medal = 'bronze' | 'silver' | 'gold';
/** Goals for one Daily attempt. `clean` means without a crash. */
export const medalGoals: { id: Medal; name: string; pizzas: number; clean: boolean; tips: number }[] = [
  { id: 'bronze', name: 'Bronze', pizzas: 1, clean: false, tips: 50 },
  { id: 'silver', name: 'Silver', pizzas: 3, clean: false, tips: 150 },
  { id: 'gold', name: 'Gold', pizzas: dailyGoal, clean: true, tips: dailyReward },
];
/** Stamps, one per day with any medal, that fill the card. */
export const stampCard = 7;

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
  { id: 'rank5', name: 'Riviera', price: 0, color: '#f4efe2', trim: '#16b8b0', unlock: { rank: 5 } },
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
    { id: 'rank3', name: 'Hot Streak', price: 0, color: '#6a2bd9', unlock: { rank: 3 } },
    { id: 'stamps7', name: 'Daily Special', price: 0, color: '#f4f4f4', unlock: { stamps: stampCard } },
  ],
  box: [
    { id: 'kraft', name: 'Original box', price: 0, color: '#ffe6a5', trim: '#e8bc78' },
    { id: 'pizzeria', name: 'Pizzeria Special', price: 500, color: '#f54441', trim: '#32b47e' },
    { id: 'midnight', name: 'Midnight Neon', price: 1200, color: '#542390', trim: '#39ffec' },
  ],
  jacket: [
    { id: 'slice', name: 'Pizza Slice', price: 0, color: '#ffc247' },
    { id: 'flame', name: 'Flame', price: 0, color: '#d7261e', unlock: { rank: 1 } },
    { id: 'bolt', name: 'Lightning Bolt', price: 0, color: '#ffd93d', unlock: { rank: 2 } },
    { id: 'crown', name: 'Crown', price: 0, color: '#ffc62e', unlock: { rank: 4 } },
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

/** The item unlocked by the full stamp card. */
export function stampItem(): { slot: Slot; item: CatalogItem } | undefined {
  for (const slot of Object.keys(catalog) as Slot[]) {
    const item = catalog[slot].find(i => i.unlock && 'stamps' in i.unlock && i.unlock.stamps === stampCard);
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

export function challenge(date = new Date()) {
  const day = date.toISOString().slice(0, 10);
  const key = 'v1-' + day;
  let seed = 2166136261;
  for (const char of key) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619);
  return { day, key, seed: seed >>> 0 };
}
export type Challenge = ReturnType<typeof challenge>;
export type DailyRecord = { score: number; pizzas: number; won: boolean };

// Derived from the day's record, so medals and stamps need no saved field of their own.
export function medals(record?: DailyRecord): Medal[] {
  return medalGoals.filter(goal => record && (goal.clean ? record.won : record.pizzas >= goal.pizzas))
    .map(goal => goal.id);
}
export const stampCount = (daily: Record<string, DailyRecord>): number =>
  Object.values(daily).filter(record => record.pizzas >= 1).length;
