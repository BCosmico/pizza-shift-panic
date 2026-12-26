import type { Phase } from './game.ts';
import { totalTips, type Tips } from './tips.ts';

export const MAX_COINS = 50;
const DRIVING_TIP_TIME = 0.6;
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

interface Coin {
  bx: number; by: number;      // cluster position in units of the cluster radius
  size: number; pop: number; depart: number; flight: number;
  curve: number; jx: number; jy: number; spin: number; rot: number;
  value: number; landed: boolean;
}
interface Active { coins: Coin[]; age: number; rate: number; amount: number }

export interface Geometry {
  /** Screen centre where coins pop, and the plate coin icon they land on, in the same pixel space. */
  cx: number; cy: number; tx: number; ty: number;
  /** Height the delivery burst pops at, the screen centre by default. */
  popY?: number;
  /** Pixels per 480-scale pixel. */
  unit: number;
}
export interface CoinPose { x: number; y: number; scale: number; alpha: number; frame: number; rot: number }
export interface LabelPose { text: string; scale: number; alpha: number }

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

function makeBurst(amount: number, seed: number, secondsLeft: number): Active {
  const count = Math.min(MAX_COINS, amount);
  const rnd = random(seed);
  const gap = Math.min(MAX_GAP, STREAM_TIME / count);
  const base = Math.floor(amount / count);
  const extra = amount - base * count;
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
  // Fit every landing into the stopped part of the delivery beat, even after braking from boost speed.
  const duration = Math.max(LABEL_TIME + LABEL_FADE, ...coins.map(coin => coin.depart + coin.flight));
  return { coins, age: 0, rate: Math.max(1, duration / secondsLeft), amount };
}

function flightPose({ tx, ty, unit }: Geometry, bx: number, by: number, k: number, spinFrame: number,
  coin: Pick<Coin, 'size' | 'curve' | 'jx' | 'jy' | 'rot'>): CoinPose {
  const e = k * k;
  return {
    x: bx + (tx + coin.jx * unit - bx) * e,
    y: by + (ty + coin.jy * unit - by) * e + Math.sin(k * Math.PI) * coin.curve * 0.6 * unit,
    scale: coin.size * 1.3 * (1 - 0.45 * e), alpha: 1, frame: spinFrame, rot: coin.rot * (1 - e),
  };
}

type Origin = { x: number; y: number };
interface RoadCoin { age: number; index: number; origin?: Origin }

/** Displays gains from progression snapshots. The HUD never awards tips. */
export function createTipsBurst(reduced: () => boolean, seed = 7, onTick?: () => void) {
  let shown = 0;
  let target = 0;
  let bump = 0;
  let serial = 0;
  let pendingDelivery = 0;
  let active: Active | undefined;
  const stream: RoadCoin[] = [];
  let driving: { amount: number; age: number; alley: boolean } | undefined;

  function reset(total: number) {
    shown = target = total;
    pendingDelivery = 0;
    stream.length = 0;
    active = undefined;
    driving = undefined;
    bump = 0;
  }

  return {
    reset,
    earn(before: Tips, after: Tips, phase: Phase) {
      const total = totalTips(after);
      const change = total - totalTips(before);
      if (change <= 0) return;
      target = total;
      if (reduced()) {
        reset(total);
        return;
      }
      const delivery = after.deliveries - before.deliveries;
      if (delivery > 0) {
        pendingDelivery = delivery;
        stream.length = 0;
        driving = undefined;
        bump = 0;
      }
      shown += change - delivery;
      const roadTips = (after.shortcuts - before.shortcuts) + (after.escapes - before.escapes)
        + (after.closeCalls - before.closeCalls);
      // Market Alley pays only once the delivery is confirmed.
      if ((phase === 'run' || phase === 'delivery') && roadTips > 0) {
        if (!driving) onTick?.();
        driving = { amount: roadTips, age: 0, alley: phase === 'delivery' };
        if (phase === 'run') {
          // A short trail per gain. Rapid gains share the trail without restarting coins in flight.
          for (let i = 0; i < Math.min(3, roadTips) && stream.length < 6; i++) {
            stream.push({ age: -i * 0.075, index: i });
          }
        }
      }
    },
    updateDriving(dt: number) {
      if (reduced()) {
        reset(target);
        return;
      }
      if (!driving) return;
      for (let i = stream.length - 1; i >= 0; i--) {
        stream[i].age += dt;
        if (stream[i].age >= FLIGHT_MIN) stream.splice(i, 1);
      }
      driving.age += dt;
      if (driving.age >= DRIVING_TIP_TIME) {
        stream.length = 0;
        driving = undefined;
      }
    },
    updateDelivery(dt: number, stopped: boolean, secondsLeft: number) {
      if (reduced()) return;
      if (pendingDelivery && stopped) {
        active = makeBurst(pendingDelivery, seed + serial++ * 7919, secondsLeft);
        pendingDelivery = 0;
      }
      if (!active) return;
      active.age += dt * active.rate;
      for (const coin of active.coins) {
        if (!coin.landed && active.age >= coin.depart + coin.flight) {
          coin.landed = true;
          shown += coin.value;
          bump = Math.min(1, bump + BUMP_PER_COIN);
          onTick?.();
        }
      }
      bump = Math.max(0, bump - dt * BUMP_DECAY);
      if (active.age >= LABEL_TIME + LABEL_FADE && active.coins.every(coin => coin.landed)) {
        active = undefined;
        shown = target;
      }
    },
    get shown() { return shown; },
    get bump() { return driving ? 0.25 * Math.max(0, 1 - driving.age / 0.24) : bump; },
    get live() { return stream.length + (active?.coins.filter(coin => !coin.landed).length ?? 0); },
    get queued() { return Math.min(MAX_COINS, pendingDelivery); },
    get lastBurstCoins() { return active?.coins.length ?? 0; },
    get busy() { return active !== undefined || stream.length > 0; },
    drivingLabel() {
      if (!driving?.alley) return undefined;
      const progress = driving.age / DRIVING_TIP_TIME;
      return { text: `+${driving.amount}`, rise: 10 * progress, alpha: Math.min(1, 2 * (1 - progress)) };
    },
    label(): LabelPose | undefined {
      if (!active || active.age >= LABEL_TIME + LABEL_FADE) return undefined;
      const { age, amount } = active;
      const scale = age < 0.15 ? 0.4 + age / 0.15 * 0.85 : age < 0.26 ? 1.25 - (age - 0.15) / 0.11 * 0.25 : 1;
      const alpha = age < LABEL_TIME ? 1 : 1 - (age - LABEL_TIME) / LABEL_FADE;
      return { text: `+${amount} TIP`, scale, alpha };
    },
    /** Poses for every visible coin, back to front. */
    coins(geometry: Geometry, riderPosition: () => Origin): CoinPose[] {
      const poses: CoinPose[] = [];
      const { cx, cy, popY = cy, unit } = geometry;
      for (const coin of stream) {
        if (coin.age < 0) continue;
        // Anchor each launch once so steering cannot drag airborne coins sideways.
        const origin = coin.origin ??= riderPosition();
        const frame = [0, 1, 2, 1][Math.floor(coin.age * 9 + coin.index) % 4];
        poses.push(flightPose(geometry, origin.x * 2 * cx, origin.y * 2 * cy, coin.age / FLIGHT_MIN, frame,
          { size: 0.86, curve: (coin.index - 1) * 14, jx: 0, jy: 0, rot: 0 }));
      }
      if (!active) return poses;
      const { age, coins } = active;
      for (const coin of coins) {
        if (coin.landed || age < coin.pop) continue;
        const bx = cx + coin.bx * CLUSTER_RADIUS * unit;
        const by = popY + coin.by * CLUSTER_RADIUS * unit;
        const spinFrame = [0, 1, 2, 1][Math.floor(age * 9 + coin.spin) % 4];
        if (age < coin.depart) {
          const k = ease(Math.min(1, (age - coin.pop) / POP_TIME));
          poses.push({ x: cx + (bx - cx) * k, y: popY + (by - popY) * k, scale: coin.size * 1.3 * k, alpha: 1, frame: spinFrame, rot: coin.rot });
        } else {
          const k = Math.min(1, (age - coin.depart) / coin.flight);
          poses.push(flightPose(geometry, bx, by, k, spinFrame, coin));
        }
      }
      return poses;
    },
  };
}

export type TipsBurst = ReturnType<typeof createTipsBurst>;
