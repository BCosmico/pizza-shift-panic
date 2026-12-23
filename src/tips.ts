import { orders } from './orders.ts';
import type { Cue, Run } from './game.ts';
import type { MegaEvent } from './stage.ts';

export const achievementTips = 25;
/** Courier Tickets: each finished ticket, and the bonus for finishing a rank. */
export const ticketTips = 30;
export const rankTips = 100;
/** Slice Trail: each collected slice pays this, and the full set pays `sliceSetTips` on top. */
export const sliceTips = 2;
export const sliceSetTips = 10;

/**
 * Tips for beating each mega event, by the cue its success emits. Every event ID needs an entry or the build fails,
 * and tests/event-tips.test.ts plays every event to prove that its entry pays.
 */
export const escapeTips: Record<MegaEvent, Partial<Record<Cue, number>>> = {
  truck: { truckClear: 15 },
  collapse: { escape: 15, perfect: 25 },
  flood: { floodClear: 15 },
  helicopter: { heliClear: 15 },
  bridge: { bridgeClear: 15 },
  wreckingBall: { craneClear: 15 },
  train: { trainClear: 15 },
  clouds: { cloudClear: 15 },
};
const escapeTipFor: Partial<Record<Cue | 'restart', number>> = Object.assign({}, ...Object.values(escapeTips));

// Amounts earned this shift. Only the sum is banked, never the section markers.
export interface Tips {
  orders: number;
  paidOrderSection?: number;
  deliveries: number;
  shortcuts: number;
  escapes: number;
  closeCalls: number;
  achievements: number;
  tickets: number;
  daily: number;
  slices: number;
  rooftopSection?: number;
  escapeSection?: number;
  /** Delivery whose slices are counted in `slicesPaid`. */
  sliceSection?: number;
  slicesPaid?: number;
  /** Delivery whose full-set bonus has paid. */
  sliceSetSection?: number;
}

export function emptyTips(): Tips {
  return { orders: 0, deliveries: 0, shortcuts: 0, escapes: 0, closeCalls: 0, achievements: 0, tickets: 0, daily: 0, slices: 0 };
}

export function totalTips(tips: Tips): number {
  return tips.orders + tips.deliveries + tips.shortcuts + tips.escapes + tips.closeCalls + tips.achievements + tips.daily
    + tips.slices + tips.tickets;
}

export function updateTips(previous: Tips, run: Run, event: Cue | 'restart', newAchievements: number,
  ticketPay = 0): Tips {
  const tips = { ...previous };
  if (event === 'deliver' && run.deliveries * 50 > previous.deliveries) {
    tips.deliveries = run.deliveries * 50;
    if (run.order && run.orderWon && previous.paidOrderSection !== run.section) {
      tips.orders += orders[run.order][2];
      tips.paidOrderSection = run.section;
    }
    if (run.alley) tips.shortcuts += 15;
  }
  if (event === 'rooftop' && previous.rooftopSection !== run.section) {
    tips.rooftopSection = run.section;
    tips.shortcuts += 15;
  }
  // Each course has one mega event, so only one escape can pay per course.
  const escapeTip = escapeTipFor[event];
  if (escapeTip && previous.escapeSection !== run.section) {
    tips.escapeSection = run.section;
    tips.escapes += escapeTip;
  }
  if (event === 'near') tips.closeCalls = run.closeCalls * 5;
  if (run.course.sliceTrail && (event === 'slice' || event === 'sliceSet')) {
    // Counted from the set of collected slices, so a repeated cue pays nothing new.
    const collected = run.slicesCollected.size;
    const paid = previous.sliceSection === run.section ? previous.slicesPaid ?? 0 : 0;
    const fresh = Math.max(0, collected - paid);
    const bonus = event === 'sliceSet' && collected === run.course.sliceTrail.slices.length
      && previous.sliceSetSection !== run.section;
    if (fresh || bonus) {
      tips.slices += fresh * sliceTips + (bonus ? sliceSetTips : 0);
      tips.sliceSection = run.section;
      tips.slicesPaid = paid + fresh;
      if (bonus) tips.sliceSetSection = run.section;
    }
  }
  tips.achievements += newAchievements * achievementTips;
  tips.tickets += ticketPay;
  return totalTips(tips) === totalTips(previous) ? previous : tips;
}
