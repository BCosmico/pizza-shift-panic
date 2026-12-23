import assert from 'node:assert/strict';
import test from 'node:test';
import { step } from '../src/game.ts';
import type { Cue } from '../src/game.ts';
import { clamp, eventTarget, MEGA_EVENTS, PROTOTYPE_EVENTS } from '../src/stage.ts';
import type { MegaEvent } from '../src/stage.ts';
import { emptyTips, escapeTips, updateTips } from '../src/tips.ts';
import { startRun } from './support/placement-driver.ts';

// Wrecking Ball and Runaway Train shipped without their escape tip because nothing tied an event to its payout.
// This plays each event for real, so a new event ID is covered as soon as it joins either pool.
function play(event: MegaEvent, seed: number) {
  const run = startRun(seed, 'downtown', event, 0);
  let tips = emptyTips();
  const cues: Cue[] = [];
  while (run.phase === 'run' && run.distance < run.course.eventSpan.end) {
    const ramp = run.course.truck?.ramp;
    const lane = ramp && run.distance < ramp.lip ? ramp.offset : eventTarget(run.course, run.distance)?.offset ?? 0;
    step(run, { steer: clamp((lane - run.offset) * 1.4, -1, 1) }, cue => {
      cues.push(cue);
      tips = updateTips(tips, run, cue, 0);
    });
  }
  return { hits: run.hits, escapes: tips.escapes, cues };
}

for (const event of [...MEGA_EVENTS, ...PROTOTYPE_EVENTS] as MegaEvent[]) {
  test(`beating ${event} pays its escape tip once`, () => {
    for (let seed = 1; seed <= 6; seed++) {
      const { hits, escapes, cues } = play(event, seed);
      assert.equal(hits, 0, `${event} seed ${seed} was not a clean ride: ${cues.join(', ')}`);
      assert.equal(escapes, event === 'collapse' ? 25 : 15,
        `${event} seed ${seed} paid ${escapes} escape tips. Add its success cue to escapeTips in src/tips.ts. Cues: ${cues.join(', ')}`);
      const success = cues.filter(cue => escapeTips[event][cue]);
      assert.equal(success.length, 1, `${event} seed ${seed} success cues: ${success.join(', ')}`);
    }
  });
}
