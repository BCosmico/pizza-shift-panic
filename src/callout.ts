import type { Award, Cue } from './game.ts';

export function createCallout() {
  let priority = 0;
  let until = 0;
  let clearedAt = -1;
  let superAt = -1;
  let text = '';
  const accents: number[] = [];
  return {
    get until() { return until; },
    get text() { return text; },
    reset() {
      priority = until = accents.length = 0;
      clearedAt = superAt = -1;
      text = '';
    },
    show(now: number, cue: Cue, label: string, impact: boolean, award?: Award) {
      // Turbo ignition has no words. The flame, ring and whoosh show it, and any callout on screen stays.
      if (cue === 'boost') return;
      const warning = cue.endsWith('Warning') || cue === 'warning' || cue === 'crosswalk' || cue === 'cartBell'
        || cue === 'floodSurge';
      const clear = cue.endsWith('Clear') || cue === 'escape' || cue === 'perfect';
      const next = warning || impact || cue === 'recovery' ? 2 : award || cue === 'superTurbo' ? 1 : 0;
      if (now < until && next < priority) return;
      const promoted = award && award.tier > award.previousTier;
      if (promoted) accents.push(award.tier);
      // Skimming the last obstacle also clears its event on that tick. The clear keeps the callout; the close call still
      // has its streak, sound and sparks.
      if (cue === 'near' && now === clearedAt && priority === 1 && !(promoted && award.tier === 5)) return;
      // Super Turbo keeps the callout over the award that lit it, whichever comes first on that tick. An event's clear
      // keeps its own words and points: the blue flame and the whoosh announce the turbo.
      if (cue === 'superTurbo' && now === clearedAt && priority === 1) return;
      if (now === superAt && next < 2 && !clear) return;
      priority = next;
      superAt = cue === 'superTurbo' ? now : -1;
      clearedAt = clear ? now : -1;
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
