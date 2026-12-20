export const paints = [
  { id: 'red', name: 'Marinara', price: 0, color: '#cc403e' },
  { id: 'mint', name: 'Fresh Mint', price: 250, color: '#36dbac' },
  { id: 'blue', name: 'Blue Rush', price: 500, color: '#4685fc' },
  { id: 'taxi', name: 'Taxi Cab', price: 1000, color: '#ffb524' },
  { id: 'grape', name: 'Grape Soda', price: 1500, color: '#a376fa' },
  { id: 'neon', name: 'Neon Nights', price: 2000, color: '#ff499b' },
  { id: 'ice', name: 'Ice Pop', price: 3000, color: '#99edff' },
  { id: 'gold', name: 'Gold Rush', price: 5000, color: '#ffe06e' },
  { id: 'black', name: 'Midnight Special', price: 10000, color: '#434864' },
];

export const catalog = {
  paint: paints,
  helmet: [
    { id: 'plain', name: 'Original helmet', price: 0, color: '#318a90' },
    { id: 'checker', name: 'Checker Stripe', price: 350, color: '#ffcb44' },
    { id: 'hotrod', name: 'Hot Rod', price: 900, color: '#ef3935' },
  ],
  box: [
    { id: 'kraft', name: 'Original box', price: 0, color: '#ffe6a5', trim: '#e8bc78' },
    { id: 'pizzeria', name: 'Pizzeria Special', price: 500, color: '#f54441', trim: '#32b47e' },
    { id: 'midnight', name: 'Midnight Neon', price: 1200, color: '#542390', trim: '#39ffec' },
  ],
};

export type Slot = keyof typeof catalog;
export type Gear = Record<Exclude<Slot, 'paint'>, { owned: string[]; equipped: string }>;

export function nextPaint(owned: string[], balance: number, gear?: Gear) {
  const available = paints.filter(item => !owned.includes(item.id));
  if (gear) for (const slot of ['helmet', 'box'] as const) {
    available.push(...catalog[slot].filter(item => !gear[slot].owned.includes(item.id)));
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
