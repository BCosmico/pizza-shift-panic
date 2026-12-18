import type { Tips } from './tips.ts';

/**
 * Model for the HUD tips plate and its coin burst. It owns no DOM and no tip amounts: callers pass the
 * gains they read from `progression.snapshot()` before and after a cue (see `tipGains`) plus the shift
 * total after the cue. The counter lands exactly on that total once every coin has landed.
 */

export const MAX_COINS = 50;
const MAX_CATCH_UP = 3;
const POP_TIME = 0.2;       // each coin pops from the centre to its place in the cluster
const POP_SPREAD = 0.14;    // coins start popping at random times inside this window
const HOLD_TIME = 0.34;     // the cluster sits still before coins leave
const STREAM_TIME = 1;      // coins leave one at a time over about this long
const MAX_GAP = 0.2;        // small bursts stream slower per coin so they never look stalled
const FLIGHT_MIN = 0.45;
const FLIGHT_SPREAD = 0.2;
const LABEL_TIME = 1.5;
const LABEL_FADE = 0.3;
const BUMP_PER_COIN = 0.35;
const BUMP_DECAY = 6;       // per second
/** Cluster radius in 480-scale pixels. Callers pass `unit`, the pixels per 480-scale pixel. */
export const CLUSTER_RADIUS = 34;

export type TipKind = keyof Pick<Tips, 'deliveries' | 'shortcuts' | 'escapes' | 'closeCalls' | 'achievements' | 'daily'>;
export interface Gain { kind: TipKind; amount: number }

const kinds: TipKind[] = ['deliveries', 'shortcuts', 'escapes', 'closeCalls', 'achievements', 'daily'];
const names: Record<TipKind, string> = {
  deliveries: 'TIP', shortcuts: 'SHORTCUT', escapes: 'ESCAPE', closeCalls: 'CLOSE CALL', achievements: 'ACHIEVEMENT', daily: 'DAILY BONUS',
};

/** Positive per-category differences between two tip snapshots, in a fixed order (delivery first). */
export function tipGains(before: Tips, after: Tips): Gain[] {
  return kinds.flatMap((kind) => after[kind] > before[kind] ? [{ kind, amount: after[kind] - before[kind] }] : []);
}

export function gainLabel(gain: Gain): string {
  return `+${gain.amount} ${names[gain.kind]}`;
}

interface Coin {
  bx: number; by: number;      // cluster position in units of the cluster radius
  size: number; pop: number; depart: number; flight: number;
  curve: number; jx: number; jy: number; spin: number; rot: number;
  value: number; landed: boolean;
}
interface Active { gain: Gain; label: string; big: boolean; coins: Coin[]; age: number; lastDepart: number }

export interface Geometry {
  /** Screen centre where coins pop, and the plate coin icon they land on, in the same pixel space. */
  cx: number; cy: number; tx: number; ty: number;
  /** Pixels per 480-scale pixel. */
  unit: number;
}
export interface CoinPose { x: number; y: number; scale: number; alpha: number; frame: number; rot: number }
export interface LabelPose { text: string; scale: number; alpha: number; big: boolean }

const ease = (x: number) => 1 - (1 - x) ** 3;

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBurst(gain: Gain, seed: number): Active {
  const count = Math.min(MAX_COINS, gain.amount);
  const rnd = random(seed);
  const gap = Math.min(MAX_GAP, STREAM_TIME / count);
  const base = Math.floor(gain.amount / count);
  const extra = gain.amount - base * count;
  const coins: Coin[] = [];
  for (let i = 0; i < count; i++) {
    const angle = rnd() * Math.PI * 2;
    const radius = Math.sqrt(rnd());
    coins.push({
      bx: Math.cos(angle) * radius, by: Math.sin(angle) * radius * 0.8 - 0.1,
      size: 0.9 + rnd() * 0.5, pop: rnd() * POP_SPREAD, depart: POP_SPREAD + POP_TIME + HOLD_TIME + i * gap,
      flight: FLIGHT_MIN + rnd() * FLIGHT_SPREAD, curve: (rnd() - 0.5) * 70, jx: (rnd() - 0.5) * 10, jy: (rnd() - 0.5) * 6,
      spin: rnd() * 4, rot: (rnd() - 0.5) * 0.7,
      // The first `extra` coins carry one more so the values add up to the gain exactly.
      value: base + (i < extra ? 1 : 0), landed: false,
    });
  }
  return { gain, label: gainLabel(gain), big: gain.kind === 'deliveries', coins, age: 0, lastDepart: coins[count - 1].depart };
}

/** `onLand` runs once for every coin that reaches the plate (never on reset or in reduced motion). */
export function createTipsBurst(reduced: () => boolean, seed = 7, onLand?: () => void) {
  let shown = 0;
  let target = 0;
  let bump = 0;
  let serial = 0;
  let lastBurstCoins = 0;
  const pending: Gain[] = [];
  let active: Active[] = [];

  function settle() {
    pending.length = 0;
    active = [];
    bump = 0;
    shown = target;
  }

  function unlanded() {
    return active.reduce((sum, burst) => sum + burst.coins.filter((coin) => !coin.landed).length, 0);
  }

  function landedAll() {
    return pending.length === 0 && active.every((burst) => burst.coins.every((coin) => coin.landed));
  }

  return {
    /** Forget every burst and show `total` at once. Used on a new shift, retry and the results screen. */
    reset(total: number) {
      target = total;
      settle();
    },
    /** One or more tip gains from a single cue. `total` is the shift total after the cue. */
    earn(gains: Gain[], total: number) {
      target = total;
      if (reduced()) {
        settle();
        return;
      }
      for (const gain of gains) {
        if (gain.amount <= 0) continue;
        pending.push(gain);
      }
      // A total that moved without a gain (nothing to fly) still has to reach the plate.
      if (!gains.length && landedAll()) shown = target;
    },
    update(realDt: number) {
      // Reduced motion switched on mid-burst drops the coins in flight and shows the total at once.
      if (reduced()) {
        if (active.length || pending.length || shown !== target) settle();
        return;
      }
      // A backlog plays faster (up to 3x) so the plate never trails the banked total for long.
      const dt = realDt * Math.min(MAX_CATCH_UP, 1 + pending.length);
      // The next queued burst starts once the previous one has sent its last coin and its coins fit
      // under MAX_COINS on screen together, which bounds the per-frame draw cost.
      const busy = active.some((burst) => burst.age < burst.lastDepart);
      if (pending.length && !busy && unlanded() + Math.min(MAX_COINS, pending[0].amount) <= MAX_COINS) {
        const started = makeBurst(pending.shift()!, seed + serial++ * 7919);
        lastBurstCoins = started.coins.length;
        active.push(started);
      }
      for (const burst of active) {
        burst.age += dt;
        for (const coin of burst.coins) {
          if (!coin.landed && burst.age >= coin.depart + coin.flight) {
            coin.landed = true;
            shown += coin.value;
            bump = Math.min(1, bump + BUMP_PER_COIN);
            onLand?.();
          }
        }
      }
      bump = Math.max(0, bump - dt * BUMP_DECAY);
      active = active.filter((burst) => burst.coins.some((coin) => !coin.landed) || (burst.age < LABEL_TIME + LABEL_FADE));
      // Every coin has landed: the counter equals the snapshot total, whatever rounding happened on the way.
      if (landedAll()) shown = target;
      if (shown > target) shown = target;
    },
    get shown() { return shown; },
    get target() { return target; },
    get bump() { return bump; },
    get lastBurstCoins() { return lastBurstCoins; },
    /** Coins of started bursts that have not landed yet (still popping, holding or flying). */
    get live() { return unlanded(); },
    /** Coins waiting in queued bursts that have not started. */
    get queued() {
      return pending.reduce((sum, gain) => sum + Math.min(MAX_COINS, gain.amount), 0);
    },
    /** True while anything is still animating, so a view can skip drawing when idle. */
    get busy() { return pending.length > 0 || active.length > 0; },
    label(): LabelPose | undefined {
      for (let i = active.length - 1; i >= 0; i--) {
        const burst = active[i];
        if (burst.age >= LABEL_TIME + LABEL_FADE) continue;
        const pop = burst.age < 0.15 ? 0.4 + burst.age / 0.15 * 0.85 : burst.age < 0.26 ? 1.25 - (burst.age - 0.15) / 0.11 * 0.25 : 1;
        const alpha = burst.age < LABEL_TIME ? 1 : 1 - (burst.age - LABEL_TIME) / LABEL_FADE;
        return { text: burst.label, scale: pop, alpha, big: burst.big };
      }
      return undefined;
    },
    /** Poses for every visible coin, back to front. */
    coins(geometry: Geometry): CoinPose[] {
      const poses: CoinPose[] = [];
      const { cx, cy, tx, ty, unit } = geometry;
      for (const burst of active) {
        for (const coin of burst.coins) {
          if (coin.landed || burst.age < coin.pop) continue;
          const bx = cx + coin.bx * CLUSTER_RADIUS * unit;
          const by = cy + coin.by * CLUSTER_RADIUS * unit;
          const spinFrame = [0, 1, 2, 1][Math.floor(burst.age * 9 + coin.spin) % 4];
          if (burst.age < coin.depart) {
            const k = ease(Math.min(1, (burst.age - coin.pop) / POP_TIME));
            poses.push({ x: cx + (bx - cx) * k, y: cy + (by - cy) * k, scale: coin.size * 1.3 * k, alpha: 1, frame: spinFrame, rot: coin.rot });
          } else {
            const k = Math.min(1, (burst.age - coin.depart) / coin.flight);
            const e = k * k;
            poses.push({
              x: bx + (tx + coin.jx * unit - bx) * e,
              y: by + (ty + coin.jy * unit - by) * e + Math.sin(k * Math.PI) * coin.curve * 0.6 * unit,
              scale: coin.size * 1.3 * (1 - 0.45 * e), alpha: 1, frame: spinFrame, rot: coin.rot * (1 - e),
            });
          }
        }
      }
      return poses;
    },
  };
}

export type TipsBurst = ReturnType<typeof createTipsBurst>;
