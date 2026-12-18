import assert from 'node:assert/strict';
import test from 'node:test';
import { createProgression } from '../src/progression.ts';
import { createRun, step } from '../src/game.ts';
import { emptyTips, totalTips } from '../src/tips.ts';
import { createTipsBurst, gainLabel, MAX_COINS, tipGains } from '../src/tips-burst.ts';
import type { Gain } from '../src/tips-burst.ts';

const geometry = { cx: 240, cy: 135, tx: 420, ty: 40, unit: 1 };

function play(burst: ReturnType<typeof createTipsBurst>, seconds: number, dt = 1 / 60) {
  for (let t = 0; t < seconds; t += dt) burst.update(dt);
}

test('gains come from category differences and label like the plan', () => {
  const before = emptyTips();
  const after = { ...before, deliveries: 50, shortcuts: 15, achievements: 25 };
  const gains = tipGains(before, after);
  assert.deepEqual(gains.map(gainLabel), ['+50 TIP', '+15 SHORTCUT', '+25 ACHIEVEMENT']);
  assert.deepEqual(tipGains(after, after), []);
});

test('one coin per tip, capped at 50 per burst, and the counter still reaches the total', () => {
  const burst = createTipsBurst(() => false);
  burst.reset(0);
  burst.earn([{ kind: 'deliveries', amount: 120 }], 120);
  assert.equal(burst.queued, MAX_COINS);
  burst.update(1 / 60);
  assert.equal(burst.lastBurstCoins, MAX_COINS);
  assert.equal(burst.queued, 0);
  assert.ok(burst.live <= MAX_COINS);
  assert.equal(burst.shown, 0);
  play(burst, 4);
  assert.equal(burst.shown, 120);
  assert.equal(burst.live, 0);
});

test('a 50 tip delivery spawns 50 coins and ticks the counter up one coin at a time', () => {
  const burst = createTipsBurst(() => false);
  burst.reset(15);
  burst.earn([{ kind: 'deliveries', amount: 50 }], 65);
  burst.update(1 / 60);
  assert.equal(burst.lastBurstCoins, 50);
  const seen = new Set<number>();
  for (let t = 0; t < 4; t += 1 / 60) {
    burst.update(1 / 60);
    assert.ok(burst.shown >= 15 && burst.shown <= 65);
    seen.add(burst.shown);
  }
  assert.ok(seen.size > 20, 'the counter counts up in many small steps');
  assert.equal(burst.shown, 65);
});

test('coins start at the exact centre and every pose stays between the centre and the plate', () => {
  const burst = createTipsBurst(() => false);
  burst.earn([{ kind: 'deliveries', amount: 50 }], 50);
  burst.update(0.001);
  for (const pose of burst.coins(geometry)) assert.ok(Math.hypot(pose.x - geometry.cx, pose.y - geometry.cy) < 2, 'invisible start at the centre');
  burst.update(0.5);
  const cluster = burst.coins(geometry);
  assert.ok(cluster.length > 0);
  for (const pose of cluster) assert.ok(Math.hypot(pose.x - geometry.cx, pose.y - geometry.cy) <= 34 * 1.01 + 1);
});

test('bursts queue instead of hiding each other', () => {
  const burst = createTipsBurst(() => false);
  burst.reset(0);
  burst.earn([{ kind: 'deliveries', amount: 50 }], 50);
  burst.earn([{ kind: 'shortcuts', amount: 15 }], 65);
  burst.earn([{ kind: 'closeCalls', amount: 5 }], 70);
  assert.equal(burst.queued, 70);
  burst.update(1 / 60);
  assert.equal(burst.lastBurstCoins, 50, 'the most recently started burst');
  assert.equal(burst.queued, 20, 'only the first burst has started');
  const labels = new Set<string>();
  for (let t = 0; t < 8; t += 1 / 60) {
    burst.update(1 / 60);
    const label = burst.label();
    if (label) labels.add(label.text);
  }
  assert.deepEqual([...labels], ['+50 TIP', '+15 SHORTCUT', '+5 CLOSE CALL']);
  assert.equal(burst.queued, 0);
  assert.equal(burst.shown, 70);
});

test('reduced motion skips the burst and updates the counter at once', () => {
  const burst = createTipsBurst(() => true);
  burst.reset(0);
  burst.earn([{ kind: 'deliveries', amount: 50 }], 50);
  assert.equal(burst.shown, 50);
  assert.equal(burst.live, 0);
  assert.equal(burst.queued, 0);
  assert.equal(burst.label(), undefined);
  assert.equal(burst.busy, false);
});

test('reset clears bursts mid-flight and shows the given total', () => {
  const burst = createTipsBurst(() => false);
  burst.earn([{ kind: 'deliveries', amount: 50 }, { kind: 'shortcuts', amount: 15 }], 65);
  play(burst, 0.8);
  burst.reset(0);
  assert.equal(burst.shown, 0);
  assert.equal(burst.live + burst.queued, 0);
  assert.equal(burst.busy, false);
  play(burst, 4);
  assert.equal(burst.shown, 0);
});

test('coin values add up exactly for amounts that do not divide evenly', () => {
  const burst = createTipsBurst(() => false);
  burst.earn([{ kind: 'daily', amount: 137 }], 137);
  play(burst, 5);
  assert.equal(burst.shown, 137);
});

test('the plate follows progression: it equals the shift total after every cue, and a restart resets it', () => {
  const progression = createProgression();
  const burst = createTipsBurst(() => false);
  const run = createRun('run', 1250);
  progression.start(run);
  burst.reset(totalTips(progression.snapshot().tips));
  let cues = 0;
  for (let i = 0; i < 60 * 60 && run.phase !== 'timeout'; i++) {
    run.offset = run.course.deliveryOffset;
    step(run, { steer: 0 }, (cue) => {
      const previous = progression.snapshot();
      progression.record(run, cue);
      const gains: Gain[] = tipGains(previous.tips, progression.snapshot().tips);
      if (gains.length) {
        cues++;
        burst.earn(gains, totalTips(progression.snapshot().tips));
      }
    });
    burst.update(1 / 60);
  }
  play(burst, 6);
  assert.equal(burst.shown, totalTips(progression.snapshot().tips));
  assert.ok(cues > 0, "the drive earned at least one tip");
  progression.start(run);
  burst.reset(totalTips(progression.snapshot().tips));
  assert.equal(burst.shown, 0);
});

test('overlapping bursts never put more than 50 coins on screen and a backlog still drains quickly', () => {
  const burst = createTipsBurst(() => false);
  burst.reset(0);
  burst.earn([{ kind: 'deliveries', amount: 50 }, { kind: 'achievements', amount: 25 }, { kind: 'shortcuts', amount: 50 }, { kind: 'daily', amount: 55 }], 180);
  assert.ok(burst.live + burst.queued > 0);
  let seconds = 0;
  while (burst.busy && seconds < 20) {
    burst.update(1 / 60);
    seconds += 1 / 60;
    assert.ok(burst.live <= MAX_COINS, `live ${burst.live}`);
    assert.ok(burst.shown <= burst.target);
  }
  assert.equal(burst.shown, 180);
  assert.ok(seconds < 8, `drained in ${seconds.toFixed(1)} s`);
});

test('switching reduced motion on mid-burst settles the coins and shows the total at once', () => {
  let reduce = false;
  const burst = createTipsBurst(() => reduce);
  burst.earn([{ kind: 'deliveries', amount: 50 }], 50);
  burst.update(0.3);
  assert.ok(burst.live > 0);
  reduce = true;
  burst.update(0.016);
  assert.equal(burst.live, 0);
  assert.equal(burst.queued, 0);
  assert.equal(burst.shown, 50);
});
