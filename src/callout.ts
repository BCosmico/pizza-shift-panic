import type { Award, Cue } from './game.ts';

export function createCallout() {
  let priority = 0;
  let until = 0;
  let text = '';
  const accents: number[] = [];
  return {
    get until() { return until; },
    get text() { return text; },
    reset() {
      priority = until = accents.length = 0;
      text = '';
    },
    show(now: number, cue: Cue, label: string, impact: boolean, award?: Award) {
      // Turbo ignition has no words. The flame, ring and whoosh show it, and any callout on screen stays.
      if (cue === 'boost') return;
      const warning = cue.endsWith('Warning') || cue === 'warning' || cue === 'crosswalk' || cue === 'cartBell'
        || cue === 'floodSurge';
      const next = warning || impact || cue === 'recovery' ? 2 : award ? 1 : 0;
      if (now < until && next < priority) return;
      priority = next;
      const promoted = award && award.tier > award.previousTier;
      if (promoted) accents.push(award.tier);
      if (promoted && award.tier === 5) label = 'PIZZA INFERNO!';
      text = award?.points ? label + ' +' + award.points : label;
      until = now + (cue === 'truckWarning' || cue === 'floodWarning' || cue === 'heliWarning' ? 2
        : cue === 'floodSurge' ? 1.5 : cue === 'warning' || cue === 'crosswalk' || cue === 'cartBell' ? 1.65 : 1.05);
    },
    finishTick(count: number, play: (tier: number) => void) {
      // A warning or a crash later in the same tick can still cancel a tier accent.
      if (priority < 2 && count) for (const tier of accents) play(tier);
      accents.length = 0;
    },
  };
}
