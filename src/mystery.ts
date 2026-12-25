/**
 * Mystery Box drop rules (plans/MYSTERY_BOX_PLAN.md). Pure: randomness is passed in and every call returns a new state.
 * The odds are cosmetic-only and boxes are never sold.
 */
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
/** Flash Flood and Wrecking Ball. */
export type MysteryEvent = 'flood' | 'crane';
export type Prize = { rarity: Rarity; slot: string; id: string; event?: MysteryEvent } | { rarity: Rarity; tips: number };
export interface MysteryState {
  /** Whether the next delivery has a box; null is not decided yet. A grab turns it false until the delivery ends. */
  offered: boolean | null;
  /**
   * Finished deliveries in a row without a box on offer. A box that was offered and missed still counts as a box, and
   * so does a grabbed one. It is -1 from the offer of a box until that delivery is finished.
   */
  dry: number;
  /** Boxes since the last epic or better, and since the last legendary. */
  sinceEpic: number;
  sinceLegendary: number;
  unopened: Prize[];
  /** Successes without the drop. */
  events: Record<MysteryEvent, number>;
}

export const emptyMystery = (): MysteryState =>
  ({ offered: null, dry: 0, sinceEpic: 0, sinceLegendary: 0, unopened: [], events: { flood: 0, crane: 0 } });

/** Percent. */
export const odds: Record<Rarity, number> = { common: 60, rare: 28, epic: 10, legendary: 2 };
const tips: Record<Rarity, number> = { common: 100, rare: 250, epic: 600, legendary: 1500 };

const items = (...keys: string[]) => keys.map(key => {
  const [slot, id] = key.split(':');
  return { slot, id };
});

export const prizes: Record<Rarity, { slot: string; id: string }[]> = {
  common: items('box:check', 'box:ladybug', 'flame:red', 'flame:melon', 'flame:mint', 'helmet:party', 'helmet:prop', 'paint:camo'),
  rare: items('outfit:aloha', 'box:chest', 'flame:sunset', 'flame:ghost', 'helmet:cowboy', 'helmet:slice', 'paint:cow', 'paint:leopard'),
  epic: items('outfit:shark', 'outfit:dapper', 'outfit:dino', 'box:boombox', 'flame:shadow', 'helmet:wizard', 'paint:flames', 'paint:circuit'),
  legendary: items('box:goldbar', 'flame:rainbow', 'helmet:king', 'paint:galaxy'),
};
export const eventPrizes: Record<MysteryEvent, { slot: string; id: string }> = {
  flood: { slot: 'helmet', id: 'duck' },
  crane: { slot: 'helmet', id: 'cone' },
};

const OFFER_CHANCE = 0.25;
/** After this many deliveries without a box, the next one has it. */
const DRY_LIMIT = 4;
/** An epic or better at least every this many boxes, and a legendary by this box. */
const EPIC_LIMIT = 15;
const LEGENDARY_LIMIT = 50;
const EVENT_CHANCE = 0.1;
const EVENT_LIMIT = 15;
/** The plan gives the event drops no rarity. */
const EVENT_RARITY: Rarity = 'rare';

export function offerBox(state: MysteryState, random: () => number): MysteryState {
  if (state.offered !== null) return state;
  const offered = state.dry >= DRY_LIMIT || random() < OFFER_CHANCE;
  return { ...state, offered, dry: offered ? -1 : state.dry };
}

/** Call once per finished delivery. An undecided delivery (the Daily run) changes nothing. */
export function finishDelivery(state: MysteryState): MysteryState {
  return state.offered === null ? state : { ...state, offered: null, dry: state.dry + 1 };
}

/** Owned, or waiting to be opened. */
function has(state: MysteryState, owned: ReadonlySet<string>, { slot, id }: { slot: string; id: string }) {
  return owned.has(`${slot}:${id}`) || state.unopened.some(prize => 'id' in prize && prize.slot === slot && prize.id === id);
}

function rollRarity(state: MysteryState, random: () => number): Rarity {
  if (state.sinceLegendary >= LEGENDARY_LIMIT - 1) return 'legendary';
  let roll = random() * 100;
  const rarity = (Object.keys(odds) as Rarity[]).find(name => (roll -= odds[name]) < 0) ?? 'legendary';
  return state.sinceEpic >= EPIC_LIMIT - 1 && rarity !== 'legendary' ? 'epic' : rarity;
}

/** At the grab, so a reload cannot reroll it. */
export function rollPrize(state: MysteryState, owned: ReadonlySet<string>, random: () => number): { state: MysteryState; prize: Prize } {
  const rarity = rollRarity(state, random);
  const left = prizes[rarity].filter(item => !has(state, owned, item));
  const prize: Prize = left.length ? { rarity, ...left[Math.floor(random() * left.length)] } : { rarity, tips: tips[rarity] };
  return {
    state: {
      ...state, offered: false, unopened: [...state.unopened, prize],
      sinceEpic: rarity === 'epic' || rarity === 'legendary' ? 0 : state.sinceEpic + 1,
      sinceLegendary: rarity === 'legendary' ? 0 : state.sinceLegendary + 1,
    },
    prize,
  };
}

/** Once per success of the event. Needs no box and leaves the box limits alone. */
export function rollEventDrop(state: MysteryState, event: MysteryEvent, owned: ReadonlySet<string>, random: () => number):
  { state: MysteryState; prize?: Prize } {
  if (has(state, owned, eventPrizes[event])) return { state };
  const successes = state.events[event] + 1;
  if (successes < EVENT_LIMIT && random() >= EVENT_CHANCE) {
    return { state: { ...state, events: { ...state.events, [event]: successes } } };
  }
  const prize: Prize = { rarity: EVENT_RARITY, ...eventPrizes[event], event };
  return { state: { ...state, events: { ...state.events, [event]: 0 }, unopened: [...state.unopened, prize] }, prize };
}

/** The saved state, with anything damaged put back to its start. `owned` prizes are dropped from the unopened ones. */
export function readMystery(data: unknown, owned: ReadonlySet<string>): MysteryState {
  const empty = emptyMystery();
  if (!data || typeof data !== 'object') return empty;
  const raw = data as Partial<Record<keyof MysteryState, unknown>>;
  const count = (value: unknown, limit: number, least = 0) =>
    Number.isInteger(value) && (value as number) >= least && (value as number) <= limit ? value as number : 0;
  const offered = typeof raw.offered === 'boolean' ? raw.offered : null;
  const events = (raw.events ?? {}) as Partial<Record<MysteryEvent, unknown>>;
  const state: MysteryState = {
    offered, dry: count(raw.dry, DRY_LIMIT, offered === null ? 0 : -1),
    sinceEpic: count(raw.sinceEpic, EPIC_LIMIT - 1), sinceLegendary: count(raw.sinceLegendary, LEGENDARY_LIMIT - 1),
    unopened: [], events: { flood: count(events.flood, EVENT_LIMIT - 1), crane: count(events.crane, EVENT_LIMIT - 1) },
  };
  for (const prize of Array.isArray(raw.unopened) ? raw.unopened : []) {
    const known = readPrize(prize);
    if (known && ('tips' in known || !has(state, owned, known))) state.unopened.push(known);
  }
  return state;
}

/** Only prizes from the tables count, so an edited save cannot hold anything else. */
function readPrize(data: Partial<{ rarity: Rarity; slot: string; id: string; event: MysteryEvent; tips: number }> | null): Prize | undefined {
  if (!data || typeof data !== 'object' || !Object.hasOwn(odds, data.rarity ?? '')) return;
  const rarity = data.rarity!;
  if (data.tips !== undefined) return data.tips === tips[rarity] ? { rarity, tips: data.tips } : undefined;
  const same = (item: { slot: string; id: string }) => item.slot === data.slot && item.id === data.id;
  const event = (Object.keys(eventPrizes) as MysteryEvent[]).find(name => name === data.event && same(eventPrizes[name]));
  if (event) return rarity === EVENT_RARITY ? { rarity, ...eventPrizes[event], event } : undefined;
  const item = prizes[rarity].find(same);
  return item && { rarity, ...item };
}
