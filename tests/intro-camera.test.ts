import assert from 'node:assert/strict';
import test from 'node:test';
import { COUNTDOWN, RETRY_COUNTDOWN } from '../src/game.ts';
import { blendView, createIntro, introPose, KICK_TIME, launchKick, pickShot, READ_TIME, SHOTS, SKIP_TIME, SLAM_TIME, type Intro, type View } from '../src/intro-camera.ts';

const chase: View = { yaw: Math.PI, radius: 9.4, height: 4.35, aim: { x: 0, y: 3, z: 0 }, fov: 0.81, roll: 0 };
const eye = (view: View) => [Math.sin(view.yaw) * view.radius, view.height, Math.cos(view.yaw) * view.radius];
const every: [Intro, number][] = [...SHOTS.map(shot => [shot, COUNTDOWN] as [Intro, number]), ['retry', RETRY_COUNTDOWN]];

test('every shot is back in the chase view before GO, at rest', () => {
  for (const [kind, duration] of every) for (const side of [1, -1] as const) for (const portrait of [false, true]) {
    for (let t = duration - READ_TIME; t <= duration; t += 1 / 60) {
      const pose = introPose(kind, t, duration, side, portrait);
      assert.equal(pose.chase, 1, `${kind} at ${t}`);
      assert.deepEqual(blendView(pose.view, chase, 1).aim, chase.aim);
      assert.ok(Math.abs(pose.armL) < 1e-6 && Math.abs(pose.armR) < 1e-6 && pose.drop === undefined, `${kind} hands on the bars`);
    }
  }
});

test('the lens moves smoothly except on the planned cuts, and never enters the scooter or the road', () => {
  for (const [kind, duration] of every) for (const side of [1, -1] as const) for (const portrait of [false, true]) {
    let previous: number[] | undefined;
    for (let frame = 0; frame <= duration * 120; frame++) {
      const t = frame / 120;
      const pose = introPose(kind, t, duration, side, portrait);
      const view = blendView(pose.view, chase, pose.chase);
      assert.ok(view.radius > 1.3 && view.height > 0.25, `${kind} at ${t}`);
      const at = eye(view);
      const cut = kind === 'cuts' && (frame === 60 || frame === 180);
      if (previous && !cut) {
        const speed = Math.hypot(...at.map((value, i) => value - previous![i])) * 120;
        assert.ok(speed < 60, `${kind} moves ${speed.toFixed(0)} m/s at ${t}`);
      }
      previous = at;
    }
  }
});

test('the seed picks the shot, all four appear and none repeats', () => {
  const seen = new Set<string>();
  let last: ReturnType<typeof pickShot> | undefined;
  for (let seed = 0; seed < 200; seed++) {
    const next = pickShot(seed, last);
    assert.equal(next, pickShot(seed, last));
    assert.notEqual(next, last);
    seen.add(last = next);
  }
  assert.equal(seen.size, 4);
});

test('the box lands once, on the count of two', () => {
  const intro = createIntro('slam');
  intro.start(1, COUNTDOWN, false);
  let slams = 0;
  for (let frame = 0; frame < 150; frame++) {
    const pose = intro.frame(COUNTDOWN - frame / 60, 1 / 60, false, false)!;
    if (pose.slammed) { slams++; assert.ok(Math.abs(frame / 60 - SLAM_TIME) < 0.02); }
  }
  assert.equal(slams, 1);
});

test('skipping reaches the chase view quickly and reduced motion never leaves it', () => {
  for (const [kind, duration] of every) {
    const intro = createIntro(kind);
    intro.start(3, duration, kind === 'retry');
    intro.frame(duration, 0, false, false);
    intro.skip();
    let before = -1;
    for (let elapsed = 0; elapsed < SKIP_TIME + 0.02; elapsed += 1 / 60) {
      const pose = intro.frame(duration - elapsed, 1 / 60, false, false)!;
      assert.ok(pose.chase >= before);
      before = pose.chase;
    }
    assert.equal(before, 1);
    intro.start(4, duration, kind === 'retry');
    assert.equal(intro.frame(duration, 0, false, true), undefined);
    assert.equal(intro.frame(undefined, 0, false, false), undefined);
  }
});

test('the launch kick starts and ends at rest', () => {
  const rest = { wheelie: 0, flame: 0, smoke: 0, fov: 0 };
  assert.deepEqual(launchKick(-1), rest);
  assert.deepEqual(launchKick(KICK_TIME), rest);
  assert.ok(launchKick(0.2).wheelie > 0.95);
  const late = launchKick(KICK_TIME - 0.001);
  assert.ok(late.wheelie < 0.01 && late.fov < 0.01);
});
