import { deliverySecondsLeft } from './game.ts';
import type { Cue, Run } from './game.ts';
import type { Records } from './records.ts';

type Event = Cue | 'restart';

interface Achievement {
  id: string;
  name: string;
  description: string;
  remaining?: (records: Records) => string;
  earned: (event: Event, run: Run, records: Records) => boolean;
}

export const achievements: Achievement[] = [
  {
    id: 'first-slice', name: 'First Slice', description: 'Deliver your first pizza.',
    remaining: () => '1 pizza to go.',
    earned: event => event === 'deliver',
  },
  {
    id: 'overdrive', name: 'Overdrive', description: 'Clear the oncoming truck.',
    earned: event => event === 'truckClear',
  },
  {
    id: 'high-and-dry', name: 'High and Dry', description: 'Ride the scaffold above the Flash Flood.',
    earned: event => event === 'floodClear',
  },
  {
    id: 'wrecking-ball-dodger', name: 'Heads Up', description: 'Dodge all three falling containers.',
    earned: event => event === 'heliClear',
  },
  {
    id: 'safe-hands', name: 'Safe Hands', description: 'Catch a pizza in midair.',
    earned: event => event === 'catch',
  },
  {
    id: 'penthouse', name: 'Penthouse', description: 'Land on a rooftop.',
    earned: event => event === 'rooftop',
  },
  {
    id: 'double-jump', name: 'Double Jump', description: 'Launch from a rooftop ramp.',
    earned: event => event === 'chain',
  },
  {
    id: 'solid-ground', name: 'Solid Ground', description: 'Make a perfect Street Collapse escape.',
    earned: event => event === 'perfect',
  },
  {
    id: 'air-delivery', name: 'Air Delivery', description: 'Land a jump at least 12 m high.',
    earned: (event, run) => ['land', 'rooftop', 'escape', 'perfect', 'bridgeClear'].includes(event) && run.bestJump >= 12,
  },
  {
    id: 'close-shave', name: 'Close Shave', description: 'Get 5 close calls in one shift.',
    earned: (event, run) => event === 'near' && run.closeCalls >= 5,
  },
  {
    id: 'still-hot', name: 'Still Hot', description: 'Deliver with at least 10 seconds left.',
    earned: (event, run) => event === 'deliver' && deliverySecondsLeft(run) >= 10,
  },
  {
    id: 'clean-start', name: 'Clean Start', description: 'Deliver the first pizza of a shift without a wipeout.',
    earned: (event, run) => event === 'deliver' && run.deliveries === 1 && run.hits === 0,
  },
  {
    id: 'rush-hour', name: 'Rush Hour', description: 'Deliver 5 pizzas in one shift.',
    earned: (event, run) => event === 'deliver' && run.deliveries >= 5,
  },
  {
    id: 'unpaid-overtime', name: 'Unpaid Overtime', description: 'Deliver 15 pizzas in one shift.',
    earned: (event, run) => event === 'deliver' && run.deliveries >= 15,
  },
  {
    id: 'regular', name: 'Regular', description: 'Deliver 10 pizzas across all shifts.',
    remaining: records => remaining(10 - records.pizzas, 'pizza'),
    earned: (event, _, records) => event === 'deliver' && records.pizzas >= 10,
  },
  {
    id: 'escape-artist', name: 'Escape Artist', description: 'Make 10 perfect escapes across all shifts.',
    remaining: records => remaining(10 - records.perfectEscapes, 'perfect escape'),
    earned: (event, _, records) => event === 'perfect' && records.perfectEscapes >= 10,
  },
  {
    id: 'employee-of-the-month', name: 'Employee of the Month', description: 'Deliver 100 pizzas across all shifts.',
    remaining: records => remaining(100 - records.pizzas, 'pizza'),
    earned: (event, _, records) => event === 'deliver' && records.pizzas >= 100,
  },
];

function remaining(count: number, unit: string) {
  return `${count} ${unit}${count === 1 ? '' : 's'} to go.`;
}

export function nextAchievement(earned: string[], records: Records) {
  const locked = achievements.filter(a => !earned.includes(a.id));
  const next = locked.find(a => a.remaining) ?? locked[0];
  if (!next) return;
  return { name: next.name, goal: next.remaining?.(records) ?? next.description };
}

export function updateAchievements(previous: string[], run: Run, event: Event, records: Records): string[] {
  const unlocked = achievements.filter(a => a.earned(event, run, records) && !previous.includes(a.id));
  return unlocked.length ? previous.concat(unlocked.map(a => a.id)) : previous;
}
