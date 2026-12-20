import { achievements, updateAchievements } from './achievements.ts';
import type { Cue, Run } from './game.ts';
import { emptyRecords, updateRecords, type Records } from './records.ts';
import { emptyTips, totalTips, updateTips } from './tips.ts';

import { catalog, type Gear, type Slot, paints, dailyGoal, dailyReward, type Challenge, type DailyRecord } from './unlocks.ts';

export interface Profile {
  records: Records;
  earned: string[];
  balance: number;
  owned: string[];
  equipped: string;
  gear: Gear;
  daily: Record<string, DailyRecord>;
}

export const profileKey = 'pizza-panic-shift:profile:v1';
type Store = Pick<Storage, 'getItem' | 'setItem'>;

function readGear(data?: Partial<Gear>): Gear {
  function load(slot: keyof Gear) {
    const saved = data?.[slot];
    const owned = catalog[slot].filter(item => !item.price ||
      (Array.isArray(saved?.owned) && saved.owned.includes(item.id))).map(item => item.id);
    return { owned, equipped: saved && owned.includes(saved.equipped) ? saved.equipped : owned[0] };
  }
  return { helmet: load('helmet'), box: load('box') };
}

function readProfile(store?: Store): Profile {
  const records = emptyRecords();
  const empty = { records, earned: [], balance: 0, owned: ['red'], equipped: 'red', gear: readGear(), daily: {} };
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
  const owned = paints.filter(p => !p.price || (Array.isArray(data.owned) && data.owned.includes(p.id))).map(p => p.id);
  const equipped = owned.includes(data.equipped) ? data.equipped : 'red';
  const daily: Profile['daily'] = {};
  for (const [key, value] of Object.entries<DailyRecord>(data.daily ?? {})) {
    if (/^v1-\d{4}-\d{2}-\d{2}$/.test(key) && Number.isSafeInteger(value?.score) && value.score >= 0
      && Number.isSafeInteger(value.pizzas) && value.pizzas >= 0) {
      daily[key] = { score: value.score, pizzas: value.pizzas, won: value.won === true };
    }
  }
  return { records, earned, balance, owned, equipped, gear: readGear(data.gear), daily };
}

export function createProgression(openStore: () => Store = () => window.localStorage) {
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

  const banked = () => totalTips(tips) * (boostedBy === undefined ? 1 : 2);

  function save() {
    try {
      store?.setItem(profileKey, JSON.stringify(profile));
    } catch {
      // Private browsing or a full quota must not interrupt a shift.
    }
  }

  // Only simulation events and explicit restarts advance the profile. A results
  // render can read this snapshot any number of times without paying again.
  function record(run: Run, event: Cue | 'restart') {
    const records = updateRecords(profile.records, run, event);
    const earned = updateAchievements(profile.earned, run, event, records);
    let nextTips = updateTips(tips, run, event, earned.length - profile.earned.length);
    let history = profile.daily;
    if (daily) {
      const best = history[daily.key] ?? { score: 0, pizzas: 0, won: false };
      const won = best.won || (event === 'deliver' && run.deliveries >= dailyGoal && !run.hits);
      if (won && !best.won) nextTips = { ...nextTips, daily: dailyReward };
      if (won !== best.won || run.score > best.score || run.deliveries > best.pizzas) {
        history = { ...history, [daily.key]: {
          score: Math.max(best.score, run.score), pizzas: Math.max(best.pizzas, run.deliveries), won,
        } };
      }
    }
    if (records === profile.records && earned === profile.earned && tips === nextTips && history === profile.daily) return;
    tips = nextTips;
    profile = { ...profile, records, earned, daily: history, balance: before.balance + banked() };
    save();
  }

  return {
    record,
    // Doubles this shift's tips once. A repeat for the same or another ad id is ignored.
    grantTipBoost(adId: string): boolean {
      if (boostedBy !== undefined || !adId) return false;
      boostedBy = adId;
      profile = { ...profile, balance: before.balance + banked() };
      save();
      return true;
    },
    selectPaint(id: string, slot: Slot = 'paint') {
      if (!Object.hasOwn(catalog, slot)) return false;
      const inventory = slot === 'paint' ? profile : profile.gear[slot];
      const item = catalog[slot].find(p => p.id === id);
      if (!item || inventory.equipped === id) return false;
      const owned = inventory.owned.includes(id);
      const cost = owned ? 0 : item.price;
      if (profile.balance < cost) return false;
      const selection = { owned: owned ? inventory.owned : [...inventory.owned, id], equipped: id };
      const change = slot === 'paint' ? selection : { gear: { ...profile.gear, [slot]: selection } };
      profile = { ...profile, ...change, balance: profile.balance - cost };
      save();
      return true;
    },
    start(previous: Run, challenge?: Challenge) {
      if (previous.phase === 'run' || previous.phase === 'delivery') record(previous, 'restart');
      daily = challenge;
      before = profile;
      tips = emptyTips();
      boostedBy = undefined;
    },
    snapshot: () => ({ before, profile, tips, daily, boosted: boostedBy !== undefined }),
  };
}

export type ShiftProgress = ReturnType<ReturnType<typeof createProgression>['snapshot']>;
