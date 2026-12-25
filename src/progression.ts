import { achievements, updateAchievements } from './achievements.ts';
import type { Cue, Run } from './game.ts';
import {
  emptyMystery, finishDelivery, offerBox, readMystery, rollEventDrop, rollPrize, type MysteryEvent, type MysteryState, type Prize,
} from './mystery.ts';
import { emptyRecords, updateRecords, type Records } from './records.ts';
import { emptyShift, readTickets, skipTicket, updateTickets, type TicketState } from './tickets.ts';
import { emptyTips, rankTips, ticketTips, totalTips, updateTips, type Tips } from './tips.ts';

import {
  catalog, dailyGoal, earnedAt, isStarter, medalGoals, medals, stampCount, type CatalogItem, type Challenge,
  type DailyRecord, type Earned, type Gear, type Medal, type Slot,
} from './unlocks.ts';

export interface Profile {
  records: Records;
  earned: string[];
  balance: number;
  owned: string[];
  equipped: string;
  gear: Gear;
  daily: Record<string, DailyRecord>;
  tickets: TicketState;
  /** Keys, `${slot}:${id}`, of the found items the player has. */
  found: string[];
  /** Mystery Boxes: the next offer, the limits and the prizes still to be opened. */
  mystery: MysteryState;
}

/** What one call just finished, for messages and reports. `rank` is the newly reached rank, and `stamp` the new
 * stamp total when today's stamp is new. `found` lists the keys of items just found, and `box` says where a Mystery Box
 * was just won: on the road or by beating an event. */
export interface Finished { tickets: string[]; rank?: number; medals: Medal[]; stamp?: number; found?: string[]; box?: 'road' | MysteryEvent }

export const profileKey = 'pizza-panic-shift:profile:v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

const findable = (Object.keys(catalog) as Slot[]).flatMap(slot => catalog[slot]
  .filter(item => item.unlock && 'found' in item.unlock).map(item => `${slot}:${item.id}`));
const december = 'outfit:santa';
const eventDrops: Partial<Record<Cue | 'restart', MysteryEvent>> = { floodClear: 'flood', craneClear: 'crane' };

// Starters are free, earned items follow what was earned, and only priced items come from the save.
function ownedIds(slot: Slot, saved: unknown, earned: Earned) {
  return catalog[slot].filter(item => isStarter(item) || earnedAt(slot, item, earned)
    || (!item.unlock && Array.isArray(saved) && saved.includes(item.id))).map(item => item.id);
}

function readGear(earned: Omit<Earned, 'outfits'>, data?: Partial<Gear>): Gear {
  // Outfits load first, because matching helmets follow them.
  let outfits: string[] = [];
  function load(slot: keyof Gear) {
    const saved = data?.[slot];
    const owned = ownedIds(slot, saved?.owned, { ...earned, outfits });
    return { owned, equipped: saved && owned.includes(saved.equipped) ? saved.equipped : owned[0] };
  }
  const outfit = load('outfit');
  outfits = outfit.owned;
  return { outfit, helmet: load('helmet'), box: load('box'), jacket: load('jacket'), flame: load('flame'), rider: load('rider') };
}

/** Adds what has been earned to the owned lists, after a new rank, stamp, outfit or found item. */
function withEarned(profile: Profile): Profile {
  const earned = {
    rank: profile.tickets.rank, stamps: stampCount(profile.daily), found: profile.found,
    outfits: profile.gear.outfit.owned,
  };
  const add = (slot: Slot, owned: string[]) => {
    const fresh = catalog[slot].filter(item => earnedAt(slot, item, earned) && !owned.includes(item.id));
    return fresh.length ? owned.concat(fresh.map(item => item.id)) : owned;
  };
  // Outfits first, so one earned just now brings its helmet with it.
  earned.outfits = add('outfit', earned.outfits);
  const gear = { ...profile.gear };
  for (const slot of Object.keys(gear) as (keyof Gear)[]) {
    gear[slot] = { ...gear[slot], owned: add(slot, gear[slot].owned) };
  }
  return { ...profile, owned: add('paint', profile.owned), gear };
}

// Earned ownership is derived on load, so it is never written beside the purchases.
function saved(profile: Profile): Profile {
  const bought = (items: CatalogItem[], owned: string[]) => owned.filter(id => !items.find(i => i.id === id)?.unlock);
  const gear = { ...profile.gear };
  for (const slot of Object.keys(gear) as (keyof Gear)[]) {
    gear[slot] = { ...gear[slot], owned: bought(catalog[slot], gear[slot].owned) };
  }
  return { ...profile, owned: bought(catalog.paint, profile.owned), gear };
}

function readProfile(store?: Store): Profile {
  const records = emptyRecords();
  const empty = {
    records, earned: [], balance: 0, owned: ['red'], equipped: 'red', gear: readGear({ rank: 0, stamps: 0, found: [] }),
    daily: {}, tickets: readTickets(undefined), found: [], mystery: emptyMystery(),
  };
  const raw = store?.getItem(profileKey);
  if (!raw) return empty;
  const data = JSON.parse(raw);
  if (!data || typeof data !== 'object') return empty;
  for (const key of Object.keys(records) as (keyof Records)[]) {
    const value = data.records?.[key];
    if (Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER
      && (['bestJump', 'fastestDelivery', 'longestShift'].includes(key) || Number.isInteger(value))) {
      records[key] = value;
    }
  }
  const earned = achievements.filter(({ id }) => Array.isArray(data.earned) && data.earned.includes(id))
    .map(({ id }) => id);
  const balance = Number.isSafeInteger(data.balance) && data.balance >= 0 ? data.balance : 0;
  const tickets = readTickets(data.tickets);
  const daily: Profile['daily'] = {};
  for (const [key, value] of Object.entries<DailyRecord>(data.daily ?? {})) {
    if (/^v1-\d{4}-\d{2}-\d{2}$/.test(key) && Number.isSafeInteger(value?.score) && value.score >= 0
      && Number.isSafeInteger(value.pizzas) && value.pizzas >= 0) {
      daily[key] = { score: value.score, pizzas: value.pizzas, won: value.won === true };
    }
  }
  const found = findable.filter(key => Array.isArray(data.found) && data.found.includes(key));
  const unlocked = { rank: tickets.rank, stamps: stampCount(daily), found };
  const owned = ownedIds('paint', data.owned, { ...unlocked, outfits: [] });
  const equipped = owned.includes(data.equipped) ? data.equipped : 'red';
  return { records, earned, balance, owned, equipped, gear: readGear(unlocked, data.gear), daily, tickets, found,
    mystery: readMystery(data.mystery, new Set(found)) };
}

export function createProgression(openStore: () => Store = () => window.localStorage, now: () => Date = () => new Date(),
  random: () => number = Math.random) {
  let store: Store | undefined;
  let profile: Profile;
  try {
    store = openStore();
    profile = readProfile(store);
  } catch {
    profile = readProfile();
  }
  let before = profile;
  let tips = emptyTips();
  // The ad id that doubled this shift's tips. One boost per shift.
  let boostedBy: string | undefined;

  let daily: Challenge | undefined;
  // "In a shift" ticket counts. Memory only.
  let shift = emptyShift();

  // What a shift's tips are worth in the bank. Only differences of this are added to the balance.
  const banked = (amounts: Tips) => totalTips(amounts) * (boostedBy === undefined ? 1 : 2);

  function save() {
    try {
      store?.setItem(profileKey, JSON.stringify(saved(profile)));
    } catch {
      // Private browsing or a full quota must not interrupt a shift.
    }
  }

  // Only simulation events and explicit restarts advance the profile. A results
  // render can read this snapshot any number of times without paying again.
  function record(run: Run, event: Cue | 'restart'): Finished {
    const ticket = updateTickets(profile.tickets, shift, run, event);
    shift = ticket.shift;
    const finished: Finished = { tickets: ticket.finished, ...(ticket.rank && { rank: ticket.rank }), medals: [] };
    const records = updateRecords(profile.records, run, event);
    const earned = updateAchievements(profile.earned, run, event, records);
    let nextTips = updateTips(tips, run, event, earned.length - profile.earned.length,
      ticket.finished.length * ticketTips + (ticket.rank ? rankTips : 0));
    let history = profile.daily;
    if (daily) {
      const best = history[daily.key] ?? { score: 0, pizzas: 0, won: false };
      const won = best.won || (event === 'deliver' && run.deliveries >= dailyGoal && !run.hits);
      if (won !== best.won || run.score > best.score || run.deliveries > best.pizzas) {
        const next = { score: Math.max(best.score, run.score), pizzas: Math.max(best.pizzas, run.deliveries), won };
        history = { ...history, [daily.key]: next };
        // Pay only what the day's record did not already cover, so retries and reloads never pay twice.
        const had = medals(best);
        finished.medals = medals(next).filter(id => !had.includes(id));
        for (const goal of medalGoals) {
          if (finished.medals.includes(goal.id)) nextTips = { ...nextTips, daily: nextTips.daily + goal.tips };
        }
        if (!best.pizzas && next.pizzas) finished.stamp = stampCount(history);
      }
    }
    // Finishing a shift in December (UTC) earns Santa's Courier for good.
    const gift = event === 'timeout' && now().getUTCMonth() === 11 && !profile.found.includes(december);
    if (gift) finished.found = [december];
    // The Daily run has no boxes and no event drops. A prize is rolled and saved here, before anything can go wrong.
    let mystery = profile.mystery;
    if (!daily) {
      const drop = eventDrops[event];
      const owned = new Set(profile.found);
      if (event === 'mysteryGrab' && mystery.offered) {
        mystery = rollPrize(mystery, owned, random).state;
        finished.box = 'road';
      } else if (event === 'deliver') mystery = finishDelivery(mystery);
      else if (drop) {
        const rolled = rollEventDrop(mystery, drop, owned, random);
        mystery = rolled.state;
        if (rolled.prize) finished.box = drop;
      }
    }
    if (records === profile.records && earned === profile.earned && tips === nextTips && history === profile.daily
      && ticket.state === profile.tickets && !gift && mystery === profile.mystery) return finished;
    const balance = profile.balance + banked(nextTips) - banked(tips);
    tips = nextTips;
    const found = gift ? [...profile.found, december] : profile.found;
    profile = { ...profile, records, earned, daily: history, balance, tickets: ticket.state, found, mystery };
    if (ticket.rank || finished.stamp || gift) profile = withEarned(profile);
    save();
    return finished;
  }

  return {
    record,
    // Doubles this shift's tips once. A repeat for the same or another ad id is ignored.
    grantTipBoost(adId: string): boolean {
      if (boostedBy !== undefined || !adId) return false;
      const unboosted = banked(tips);
      boostedBy = adId;
      profile = { ...profile, balance: profile.balance + banked(tips) - unboosted };
      save();
      return true;
    },
    // Counts a ticket as finished without its tips. A rank it completes pays at once, outside any shift's tips.
    skipTicket(id: string): Finished | undefined {
      const result = skipTicket(profile.tickets, id);
      if (!result) return;
      profile = { ...profile, tickets: result.state };
      if (result.completed) {
        shift = { ...shift, finished: result.completed };
        profile = withEarned({ ...profile, balance: profile.balance + rankTips });
      }
      save();
      return { tickets: [id], ...(result.completed && { rank: result.state.rank }), medals: [] };
    },
    // Gives a found item for good. False if it is already owned or is not a found item.
    grant(slot: Slot, id: string): boolean {
      const key = `${slot}:${id}`;
      if (!findable.includes(key) || profile.found.includes(key)) return false;
      profile = withEarned({ ...profile, found: [...profile.found, key] });
      save();
      return true;
    },
    // Whether the course about to start has a box. Decided once and saved, so a restart cannot ask again.
    offerBox(): boolean {
      if (daily) return false;
      const mystery = offerBox(profile.mystery, random);
      if (mystery !== profile.mystery) {
        profile = { ...profile, mystery };
        save();
      }
      return mystery.offered === true;
    },
    // Opens the box that has waited longest: gives its item for good or pays its tips, outside any shift's tips.
    openBox(): Prize | undefined {
      const [prize, ...unopened] = profile.mystery.unopened;
      if (!prize) return;
      profile = { ...profile, mystery: { ...profile.mystery, unopened } };
      profile = 'tips' in prize ? { ...profile, balance: profile.balance + prize.tips }
        : withEarned({ ...profile, found: [...profile.found, `${prize.slot}:${prize.id}`] });
      save();
      return prize;
    },
    selectPaint(id: string, slot: Slot = 'paint') {
      if (!Object.hasOwn(catalog, slot)) return false;
      const inventory = slot === 'paint' ? profile : profile.gear[slot];
      const item = catalog[slot].find(p => p.id === id);
      if (!item || inventory.equipped === id) return false;
      const owned = inventory.owned.includes(id);
      if (!owned && item.unlock) return false;
      const cost = owned ? 0 : item.price;
      if (profile.balance < cost) return false;
      const selection = { owned: owned ? inventory.owned : [...inventory.owned, id], equipped: id };
      const change = slot === 'paint' ? selection : { gear: { ...profile.gear, [slot]: selection } };
      profile = withEarned({ ...profile, ...change, balance: profile.balance - cost });
      save();
      return true;
    },
    start(previous: Run, challenge?: Challenge) {
      if (previous.phase === 'run' || previous.phase === 'delivery') record(previous, 'restart');
      daily = challenge;
      shift = emptyShift();
      before = profile;
      tips = emptyTips();
      boostedBy = undefined;
    },
    snapshot: () => ({ before, profile, tips, daily, shift, boosted: boostedBy !== undefined }),
  };
}

export type ShiftProgress = ReturnType<ReturnType<typeof createProgression>['snapshot']>;
