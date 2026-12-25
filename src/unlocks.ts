/** How an item is earned instead of bought. `found` items are owned only when `${slot}:${id}` is in the profile's list. */
export type Unlock = { rank: number } | { stamps: number } | { outfit: string } | { found: true };
/** What earned ownership follows: courier rank, daily stamps, found keys and owned outfit ids. */
export type Earned = { rank: number; stamps: number; found: string[]; outfits: string[] };
/** Price 0 without `unlock` means starter. Items with `unlock` cannot be bought. One with `with` is for sale and also
 * comes with that outfit. */
export interface CatalogItem { id: string; name: string; price: number; color: string; trim?: string; unlock?: Unlock; with?: string }

export const isStarter = (item: CatalogItem) => !item.price && !item.unlock;
/** Whether this earned item is granted. */
export function earnedAt(slot: string, { id, unlock, with: set }: CatalogItem, earned: Earned) {
  if (set && earned.outfits.includes(set)) return true;
  if (!unlock) return false;
  if ('rank' in unlock) return earned.rank >= unlock.rank;
  if ('stamps' in unlock) return earned.stamps >= unlock.stamps;
  if ('outfit' in unlock) return earned.outfits.includes(unlock.outfit);
  return earned.found.includes(`${slot}:${id}`);
}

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
  { id: 'stripes', name: 'Racing Stripes', price: 2000, color: '#1f5fd8' },
  { id: 'checker', name: 'Checkerboard', price: 2500, color: '#e0302c' },
  { id: 'candy', name: 'Candy Cane', price: 3000, color: '#e0243a' },
  { id: 'melon', name: 'Watermelon', price: 3000, color: '#ff4a5e' },
  { id: 'pepperoni', name: 'Pepperoni', price: 4000, color: '#ffc83a' },
  { id: 'tiger', name: 'Tiger', price: 5000, color: '#ff8a1e' },
  { id: 'rank5', name: 'Riviera', price: 0, color: '#f4efe2', trim: '#16b8b0', unlock: { rank: 5 } },
  { id: 'camo', name: 'Bubblegum Camo', price: 0, color: '#ff4aa0', unlock: { found: true } },
  { id: 'cow', name: 'Moo-ped', price: 0, color: '#fbf7ee', unlock: { found: true } },
  { id: 'leopard', name: 'Leopard', price: 0, color: '#c8741e', unlock: { found: true } },
  { id: 'flames', name: 'Hot Flames', price: 0, color: '#ff7a14', unlock: { found: true } },
  { id: 'circuit', name: 'Circuit', price: 0, color: '#22e8a0', unlock: { found: true } },
  { id: 'galaxy', name: 'Galaxy', price: 0, color: '#8a3ae0', unlock: { found: true } },
];

export const catalog: {
  paint: CatalogItem[];
  helmet: CatalogItem[];
  box: (CatalogItem & { trim: string })[];
  jacket: CatalogItem[];
  outfit: CatalogItem[];
  flame: CatalogItem[];
  rider: CatalogItem[];
} = {
  paint: paints,
  helmet: [
    // What the rider wears without a choice: a helmet, a cap or just the hair (riders.ts).
    { id: 'plain', name: "Rider's own", price: 0, color: '#318a90' },
    { id: 'none', name: 'No headgear', price: 0, color: '#dfa47c' },
    { id: 'bolt', name: 'Original helmet', price: 0, color: '#318a90' },
    { id: 'checker', name: 'Checker Stripe', price: 350, color: '#ffcb44' },
    { id: 'hotrod', name: 'Hot Rod', price: 900, color: '#ef3935' },
    { id: 'rank3', name: 'Hot Streak', price: 0, color: '#6a2bd9', unlock: { rank: 3 } },
    { id: 'stamps7', name: 'Extra Cheese', price: 0, color: '#35b83c', unlock: { stamps: stampCard } },
    // Each comes with its outfit and shares its id.
    { id: 'racer', name: 'Lucky Seven helmet', price: 0, color: '#e42a2e', unlock: { outfit: 'racer' } },
    { id: 'bee', name: 'Buzz helmet', price: 0, color: '#ffc51c', unlock: { outfit: 'bee' } },
    { id: 'ninja', name: 'Ninja hood', price: 0, color: '#5a60a8', unlock: { outfit: 'ninja' } },
    { id: 'robot', name: 'Robo helmet', price: 0, color: '#8fa3b8', unlock: { outfit: 'robot' } },
    { id: 'astro', name: 'Moon helmet', price: 0, color: '#ff7a1c', unlock: { outfit: 'astro' } },
    { id: 'bones', name: 'Skull helmet', price: 0, color: '#f7f1da', unlock: { outfit: 'bones' } },
    { id: 'chef', name: 'Chef Hat', price: 800, color: '#f4f0f4', with: 'chef' },
    { id: 'antennae', name: 'Bee Antennae', price: 1200, color: '#ffc51c' },
    { id: 'viking', name: 'Viking', price: 3000, color: '#a8b4c4' },
    { id: 'santa', name: 'Santa Hat', price: 0, color: '#d3202c', unlock: { outfit: 'santa' } },
    { id: 'party', name: 'Party Hat', price: 0, color: '#ff4a9a', unlock: { found: true } },
    { id: 'prop', name: 'Propeller Cap', price: 0, color: '#e8332f', unlock: { found: true } },
    { id: 'cowboy', name: 'Cowboy Hat', price: 0, color: '#b87838', unlock: { found: true } },
    { id: 'slice', name: 'Slice Hat', price: 0, color: '#ffd24a', unlock: { found: true } },
    { id: 'wizard', name: 'Wizard', price: 0, color: '#5a3ac8', unlock: { found: true } },
    { id: 'king', name: 'Pizza King', price: 0, color: '#ffc62e', unlock: { found: true } },
    { id: 'cone', name: 'Traffic Cone', price: 0, color: '#ff6a1c', unlock: { found: true } },
    { id: 'duck', name: 'Rubber Duck', price: 0, color: '#ffd42a', unlock: { found: true } },
    { id: 'aloha', name: 'Beach helmet', price: 0, color: '#f4f0f4', unlock: { outfit: 'aloha' } },
    { id: 'tophat', name: 'Top Hat', price: 0, color: '#20202c', unlock: { outfit: 'dapper' } },
    { id: 'dino', name: 'Dino helmet', price: 0, color: '#4cb83a', unlock: { outfit: 'dino' } },
    { id: 'shark', name: 'Shark helmet', price: 0, color: '#4a86b0', unlock: { outfit: 'shark' } },
  ],
  box: [
    { id: 'kraft', name: 'Original box', price: 0, color: '#ffe6a5', trim: '#e8bc78' },
    { id: 'pizzeria', name: 'Pizzeria Special', price: 500, color: '#f54441', trim: '#32b47e' },
    { id: 'midnight', name: 'Midnight Neon', price: 1200, color: '#542390', trim: '#39ffec' },
    { id: 'melon', name: 'Watermelon', price: 800, color: '#58c04a', trim: '#1f7a34' },
    { id: 'gift', name: 'Gift Wrap', price: 1000, color: '#d8243a', trim: '#ffd23a' },
    { id: 'cheese', name: 'Big Cheese', price: 2000, color: '#ffd84a', trim: '#d8921a' },
    { id: 'dice', name: 'Lucky Dice', price: 2500, color: '#fffaf0', trim: '#1c1a26' },
    { id: 'check', name: 'Checkerboard', price: 0, color: '#f8f4ea', trim: '#1c1a26', unlock: { found: true } },
    { id: 'ladybug', name: 'Ladybug', price: 0, color: '#e8281e', trim: '#1c1620', unlock: { found: true } },
    { id: 'chest', name: 'Treasure Chest', price: 0, color: '#8a4e24', trim: '#ffc62e', unlock: { found: true } },
    { id: 'boombox', name: 'Boombox', price: 0, color: '#2c2a3c', trim: '#c0c8d8', unlock: { found: true } },
    { id: 'goldbar', name: 'Gold Bar', price: 0, color: '#ffc62e', trim: '#fff3a0', unlock: { found: true } },
  ],
  jacket: [
    { id: 'slice', name: 'Pizza Slice', price: 0, color: '#ffc247' },
    { id: 'flame', name: 'Flame', price: 0, color: '#d7261e', unlock: { rank: 1 } },
    { id: 'bolt', name: 'Lightning Bolt', price: 0, color: '#ffd93d', unlock: { rank: 2 } },
    { id: 'crown', name: 'Crown', price: 0, color: '#ffc62e', unlock: { rank: 4 } },
  ],
  outfit: [
    { id: 'own', name: 'Own clothes', price: 0, color: '#cf6841' },
    { id: 'chef', name: 'Head Chef', price: 1500, color: '#f6f1e6' },
    { id: 'racer', name: 'Lucky Seven', price: 2500, color: '#e42a2e' },
    { id: 'bee', name: 'Buzz Delivery', price: 3500, color: '#ffc51c' },
    { id: 'ninja', name: 'Night Ninja', price: 5000, color: '#5a60a8' },
    { id: 'robot', name: 'Robo-Rider', price: 7500, color: '#8fa3b8' },
    { id: 'astro', name: 'Moon Crust', price: 12000, color: '#ff7a1c' },
    { id: 'bones', name: 'Bone Rattler', price: 0, color: '#f7f1da', unlock: { stamps: 14 } },
    { id: 'santa', name: "Santa's Courier", price: 0, color: '#d3202c', unlock: { found: true } },
    { id: 'aloha', name: 'Aloha', price: 0, color: '#18a8b8', unlock: { found: true } },
    { id: 'shark', name: 'Big Bite', price: 0, color: '#4a86b0', unlock: { found: true } },
    { id: 'dapper', name: 'Sharp Dresser', price: 0, color: '#20202c', unlock: { found: true } },
    { id: 'dino', name: 'Dino Dash', price: 0, color: '#4cb83a', unlock: { found: true } },
  ],
  flame: [
    { id: 'orange', name: 'Original', price: 0, color: '#ff7a14' },
    { id: 'lime', name: 'Slime', price: 1200, color: '#54e028' },
    { id: 'pink', name: 'Hot Pink', price: 1200, color: '#ff5ab8' },
    { id: 'grape', name: 'Grape', price: 2000, color: '#a850ff' },
    { id: 'gold', name: 'Gold', price: 6000, color: '#ffc81e' },
    { id: 'red', name: 'Cherry Bomb', price: 0, color: '#ff2a3a', unlock: { found: true } },
    { id: 'melon', name: 'Watermelon', price: 0, color: '#ff4a6a', unlock: { found: true } },
    { id: 'mint', name: 'Mint', price: 0, color: '#3ae8b8', unlock: { found: true } },
    { id: 'sunset', name: 'Sunset', price: 0, color: '#ff5a4a', unlock: { found: true } },
    { id: 'ghost', name: 'Ghost', price: 0, color: '#dce4ee', unlock: { found: true } },
    { id: 'shadow', name: 'Shadow', price: 0, color: '#4a2a78', unlock: { found: true } },
    { id: 'rainbow', name: 'Rainbow', price: 0, color: '#ffc81e', unlock: { found: true } },
  ],
  rider: [
    { id: 'marco', name: 'Marco', price: 0, color: '#cf6841' },
    { id: 'pepper', name: 'Pepper', price: 0, color: '#ffc22a' },
    { id: 'roxy', name: 'Roxy', price: 1000, color: '#18a09a' },
    { id: 'sal', name: 'Big Sal', price: 1500, color: '#d8372c' },
    { id: 'otis', name: 'Otis', price: 1500, color: '#2f9e5a' },
    { id: 'luna', name: 'Luna', price: 2000, color: '#7a56d8' },
    { id: 'kenji', name: 'Kenji', price: 2500, color: '#e0463a' },
    { id: 'bianca', name: 'Bianca', price: 2500, color: '#ff6fae' },
    { id: 'coco', name: 'Coco', price: 3500, color: '#ff5fb0' },
    { id: 'dex', name: 'Dex', price: 3500, color: '#7dff3a' },
    { id: 'viggo', name: 'Viggo', price: 5000, color: '#c8b090' },
    { id: 'rosa', name: 'Nonna Rosa', price: 8000, color: '#c84a6a' },
  ],
};

export type Slot = keyof typeof catalog;
/** The id to draw for every slot. */
export type Look = Record<Slot, string>;
export type Gear = Record<Exclude<Slot, 'paint'>, { owned: string[]; equipped: string }>;

/** The item unlocked by reaching `rank`, if any. */
export function rankItem(rank: number): { slot: Slot; item: CatalogItem } | undefined {
  for (const slot of Object.keys(catalog) as Slot[]) {
    const item = catalog[slot].find(i => i.unlock && 'rank' in i.unlock && i.unlock.rank === rank);
    if (item) return { slot, item };
  }
}

/** The item unlocked at exactly this many stamps, if any. */
export function stampItemAt(stamps: number): { slot: Slot; item: CatalogItem } | undefined {
  for (const slot of Object.keys(catalog) as Slot[]) {
    const item = catalog[slot].find(i => i.unlock && 'stamps' in i.unlock && i.unlock.stamps === stamps);
    if (item) return { slot, item };
  }
}

/** The item unlocked by the full stamp card. */
export const stampItem = () => stampItemAt(stampCard);

/** The helmet that comes with an outfit, if it has one. */
export const matchingHelmet = (outfitId: string): CatalogItem | undefined =>
  catalog.helmet.find(item => item.with === outfitId || (item.unlock && 'outfit' in item.unlock && item.unlock.outfit === outfitId));

/** Slots with something to buy, in the order that breaks a price tie. */
export const forSaleSlots: Slot[] = (Object.keys(catalog) as Slot[]).filter(slot => catalog[slot].some(item => item.price));

export function nextPaint(owned: string[], balance: number, gear?: Gear) {
  // Earned items are never for sale, so they are neither suggested nor needed for a full collection.
  const forSale = (items: CatalogItem[], have: string[]) => items.filter(item => !item.unlock && !have.includes(item.id));
  const available = forSaleSlots.flatMap(slot => slot === 'paint' ? forSale(paints, owned)
    : gear ? forSale(catalog[slot], gear[slot].owned) : []);
  // Stable sort gives paints priority over gear at the same price.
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
