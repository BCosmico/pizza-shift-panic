import type { Cue, Run } from './game.ts';

export interface Records {
  score: number;
  deliveries: number;
  bestJump: number;
  longestShift: number;
  fastestDelivery: number;
  pizzas: number;
  perfectEscapes: number;
}

export function emptyRecords(): Records {
  return {
    score: 0, deliveries: 0, bestJump: 0, longestShift: 0, fastestDelivery: 0,
    pizzas: 0, perfectEscapes: 0,
  };
}

// Compare seconds at display precision so floating-point drift cannot break a tie.
const seconds = (time: number) => Math.round(time * 100) / 100;

// Consume each simulation cue once. Only deliver and perfect add lifetime counts.
// Score can drop on impact, so keep its peak. bestJump only changes on landing.
export function updateRecords(previous: Records, run: Run, event: Cue | 'restart'): Records {
  const delivered = event === 'deliver';
  const score = Math.max(previous.score, run.score);
  const deliveries = Math.max(previous.deliveries, run.deliveries);
  const bestJump = Math.max(previous.bestJump, run.bestJump);

  // Active riding includes connectors and excludes countdown, pauses, tally and penalties.
  const longestShift = delivered || event === 'timeout' || event === 'restart'
    ? Math.max(previous.longestShift, seconds(run.totalTime)) : previous.longestShift;
  // The delivery clock includes penalties and stops at the bay. Zero means no finish.
  const time = seconds(run.elapsed);
  const fastestDelivery = delivered && (!previous.fastestDelivery || time < previous.fastestDelivery)
    ? time : previous.fastestDelivery;

  if (!delivered && event !== 'perfect' && score === previous.score && deliveries === previous.deliveries
    && bestJump === previous.bestJump && longestShift === previous.longestShift) return previous;
  return {
    score, deliveries, bestJump, longestShift, fastestDelivery,
    pizzas: previous.pizzas + Number(delivered),
    perfectEscapes: previous.perfectEscapes + Number(event === 'perfect'),
  };
}

// Once a record changes from its pre-shift value, further gains are part of the same milestone.
export function milestones(start: Records, previous: Records, current: Records) {
  const labels = { score: 'Score', bestJump: 'Jump', deliveries: 'Pizzas',
    fastestDelivery: 'Speed', longestShift: 'Endurance' };
  return (Object.keys(labels) as (keyof typeof labels)[])
    .filter(key => previous[key] === start[key] && current[key] !== previous[key])
    .map(key => labels[key]);
}
