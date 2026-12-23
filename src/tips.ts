import { orders } from './orders.ts';
import type { Cue, Run } from './game.ts';
import type { MegaEvent } from './stage.ts';

export const achievementTips = 25;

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
  daily: number;
  rooftopSection?: number;
  escapeSection?: number;
}

export function emptyTips(): Tips {
  return { orders: 0, deliveries: 0, shortcuts: 0, escapes: 0, closeCalls: 0, achievements: 0, daily: 0 };
}

export function totalTips(tips: Tips): number {
  return tips.orders + tips.deliveries + tips.shortcuts + tips.escapes + tips.closeCalls + tips.achievements + tips.daily;
}

export function updateTips(previous: Tips, run: Run, event: Cue | 'restart', newAchievements: number): Tips {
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
  tips.achievements += newAchievements * achievementTips;
  return totalTips(tips) === totalTips(previous) ? previous : tips;
}
