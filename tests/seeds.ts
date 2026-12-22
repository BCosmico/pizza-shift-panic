import { makeCourse, megaEvent, MEGA_EVENTS } from '../src/stage.ts';
import type { MegaEvent } from '../src/stage.ts';

export type EventPlan = readonly (MegaEvent | undefined)[];
export const LEGACY_EVENTS = ['truck', 'collapse', 'flood', 'helicopter'] as const;
export const LEGACY_EVENT_QUERY = `events=${LEGACY_EVENTS.join(',')}`;

// First seed whose deliveries follow the plan, where undefined entries accept any event.
export function seedForPlan(plan: EventPlan, from = 0, pool: readonly MegaEvent[] = MEGA_EVENTS) {
  for (let seed = from; seed < from + 200000; seed++) {
    if (plan.every((event, section) => !event || megaEvent(section, seed, pool) === event)) return seed;
  }
  throw new Error(`No seed for ${plan.join(',')}`);
}

// The pre-0.21 schedule: a truck on odd-numbered deliveries and Street Collapse on even ones.
export const CLASSIC_SEED = seedForPlan(['truck', 'collapse', 'truck', 'collapse', 'truck', 'collapse', 'truck', 'collapse'], 0, LEGACY_EVENTS);

export function seedWithEvent(event: MegaEvent, section = 0, from = 0) {
  const plan: (MegaEvent | undefined)[] = Array(section + 1).fill(undefined);
  plan[section] = event;
  return seedForPlan(plan, from);
}

/** Events whose payload is on the course; Wrecking Ball's payload is `crane`. */
export function eventsOf(course: ReturnType<typeof makeCourse>) {
  return MEGA_EVENTS.filter((kind) => (kind === 'wreckingBall' ? course.crane : course[kind]));
}

export { MEGA_EVENTS };
