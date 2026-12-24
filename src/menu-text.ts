/** Wording on the main menu. Pure: no DOM. */
import { medalGoals, medals, type DailyRecord } from './unlocks.ts';

/** Today's next goal on the daily ticket, and the medal and tips it pays. */
export function dailyGoal(record?: DailyRecord) {
  const earned = medals(record);
  const next = medalGoals.find(goal => !earned.includes(goal.id));
  if (!next) return { goal: 'All medals earned', pay: '' };
  const { name, pizzas, clean, tips } = next;
  return {
    goal: `Deliver ${pizzas} ${pizzas === 1 ? 'pizza' : 'pizzas'}${clean ? ', no crash' : ''}`,
    pay: `${name} · +${tips} tips`,
  };
}

/** Time to the next daily run at UTC midnight: whole hours, or whole minutes in the last hour and never 0. */
export function newRunIn(now: Date) {
  const left = 86_400_000 - now.getTime() % 86_400_000;
  return left >= 3_600_000 ? `New in ${Math.floor(left / 3_600_000)}h`
    : `New in ${Math.max(1, Math.floor(left / 60_000))} min`;
}

/** The rank strip has one row, so it drops the first word of the longest reward. */
export const shortUnlock = (name: string) => name.replace('Lightning ', '');

export const goalsDone = (done: number, total: number) => `${done} of ${total} goals done`;
