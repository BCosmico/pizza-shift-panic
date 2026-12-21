import { orders } from './orders.ts';
import type { Cue, Run } from './game.ts';

export const achievementTips = 25;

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
  if ((event === 'truckClear' || event === 'floodClear' || event === 'heliClear' || event === 'bridgeClear' || event === 'escape' || event === 'perfect') && previous.escapeSection !== run.section) {
    tips.escapeSection = run.section;
    tips.escapes += event === 'perfect' ? 25 : 15;
  }
  if (event === 'near') tips.closeCalls = run.closeCalls * 5;
  tips.achievements += newAchievements * achievementTips;
  return totalTips(tips) === totalTips(previous) ? previous : tips;
}
