import assert from 'node:assert/strict';
import test from 'node:test';
import { COUNTDOWN } from '../src/game.ts';
import type { View } from '../src/intro-camera.ts';
import { createTitle, FLICKER_EVERY, HERO_SIZE, LEAVE_TIME, leaveView, SIGN, TITLE_HEADING, titleArea, titleHero, titlePose, titleView, TRAFFIC_EVERY, type FreeArea } from '../src/title-scene.ts';

/** Where a shop point lands in the window, as fractions from the left and the top. Written as world.ts places its camera. */
function onScreen(view: View, aspect: number, point: { x: number; y: number; z: number }) {
  const hero = titleHero(aspect);
  const cos = Math.cos(TITLE_HEADING), sin = Math.sin(TITLE_HEADING);
  const place = (x: number, y: number, z: number) => [hero.x + x * cos + z * sin, y, hero.z - x * sin + z * cos];
  const eye = place(Math.sin(view.yaw) * view.radius, view.height, Math.cos(view.yaw) * view.radius);
  const aim = place(view.aim.x, view.aim.y, view.aim.z);
  const unit = (v: number[]) => v.map(n => n / Math.hypot(...v));
  const forward = unit(aim.map((n, i) => n - eye[i]));
  const right = unit([forward[2], 0, -forward[0]]);
  const up = [forward[1] * right[2] - forward[2] * right[1], forward[2] * right[0] - forward[0] * right[2], forward[0] * right[1] - forward[1] * right[0]];
  const to = [point.x, point.y, point.z].map((n, i) => n - eye[i]);
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const depth = dot(to, forward);
  assert.ok(depth > 0.5, 'in front of the camera');
  const tan = Math.tan(view.fov / 2);
  const [halfX, halfY] = aspect >= 1 ? [tan * aspect, tan] : [tan, tan / aspect];
  return { x: 0.5 + dot(to, right) / depth / halfX / 2, y: 0.5 - dot(to, up) / depth / halfY / 2 };
}

const windows: [string, number, FreeArea?][] = [['phone', 390 / 680], ['small phone', 360 / 640], ['tall phone', 390 / 844], ['tablet', 768 / 1024],
  ['almost square', 0.98], ['square', 1], ['desktop', 1280 / 720], ['short', 640 / 320], ['wide', 21 / 9],
  ['measured', 390 / 680, { left: 0, right: 1, top: 0.2, bottom: 0.5 }]];

test('the sign and the courier fit the space the menu leaves, in every window shape', () => {
  for (const [name, aspect, area] of windows) {
    const free = area ?? titleArea(aspect);
    const view = titleView(aspect, area);
    const hero = titleHero(aspect);
    assert.ok(view.fov > 0.2 && view.fov < 1.6, `${name} lens ${view.fov}`);
    const points = [SIGN.left, SIGN.right].flatMap(x => [SIGN.bottom, SIGN.top].map(y => onScreen(view, aspect, { x, y, z: SIGN.z })))
      .concat([-1, 1].flatMap(side => [0, HERO_SIZE.height].map(y => onScreen(view, aspect, { x: hero.x + side * HERO_SIZE.half, y, z: hero.z }))));
    for (const point of points) {
      assert.ok(point.x > free.left - 0.01 && point.x < free.right + 0.01, `${name} x ${point.x.toFixed(3)}`);
      assert.ok(point.y > free.top - 0.01 && point.y < free.bottom + 0.01, `${name} y ${point.y.toFixed(3)}`);
    }
    const height = (points[4].y + points[6].y) / 2 - (points[5].y + points[7].y) / 2;
    assert.ok(height > 0.1, `${name} courier is ${height.toFixed(2)} of the window`);
    assert.ok(points[1].y < points[5].y, 'the sign is above the helmet');
  }
});

test('the neon flickers now and then, below three flashes in any second', () => {
  const step = 1 / 120;
  const dips: number[] = [];
  let lit = true;
  for (let time = 0; time < 120; time += step) {
    const { neon } = titlePose(time, false);
    assert.ok(neon > 0 && neon <= 1);
    if (lit && neon < 0.9) dips.push(time);
    lit = neon >= 0.9;
  }
  assert.ok(dips.length >= 10 && dips[0] >= FLICKER_EVERY - 1);
  for (const dip of dips) assert.ok(dips.filter(other => other >= dip && other < dip + 1).length < 3, `flashes after ${dip}`);
});

test('the courier breathes and looks around without a jump, and traffic leaves the road empty most of the time', () => {
  let before = titlePose(0, false);
  let busy = 0;
  const frames = TRAFFIC_EVERY * 4 * 60;
  for (let frame = 1; frame < frames; frame++) {
    const pose = titlePose(frame / 60, false);
    assert.ok(Math.abs(pose.look - before.look) < 0.04 && Math.abs(pose.look) < 0.7, `look at ${frame}`);
    assert.ok(Math.abs(pose.breathe - before.breathe) < 0.05 && pose.breathe >= 0 && pose.breathe <= 1);
    assert.ok(pose.steam.every(age => age >= 0 && age < 1));
    if (pose.traffic !== undefined) busy++;
    before = pose;
  }
  assert.ok(busy > 0 && busy / frames < 0.3);
});

test('reduced motion is a still scene with steady neon', () => {
  for (let time = 0; time < 60; time += 0.37) assert.deepEqual(titlePose(time, true), { neon: 1, steam: [], look: 0, breathe: 0 });
});

test('leaving takes at most 0.35 s, pushes in from the still view and never outlasts the countdown', () => {
  assert.ok(LEAVE_TIME <= 0.35 && LEAVE_TIME < COUNTDOWN);
  const view = titleView(16 / 9);
  assert.deepEqual(leaveView(view, 0), { ...view, roll: 0 });
  let radius = Infinity;
  for (let t = 0; t <= LEAVE_TIME; t += 1 / 60) {
    const push = leaveView(view, t);
    assert.ok(push.radius <= radius && push.radius > 2 && push.height > 0.5);
    radius = push.radius;
  }
  const title = createTitle();
  assert.equal(title.frame(true, 0.1, false)?.leave, undefined);
  title.leave();
  let shown = 0;
  while (title.frame(false, 1 / 60, false, shown)?.leave === shown) shown += 1 / 60;
  assert.ok(shown > 0.3 && shown <= LEAVE_TIME + 1 / 60, `shown for ${shown}`);
});

test('the cut comes on the 21st step of a countdown counted down in 60ths', () => {
  const title = createTitle();
  title.leave();
  let countdown = COUNTDOWN;
  let steps = 0;
  while (title.frame(false, 1 / 60, false, COUNTDOWN - countdown)) { countdown -= 1 / 60; steps++; }
  assert.equal(steps, 21);
});

test('a skip or reduced motion cuts straight to the countdown shot, and the menu opens afresh', () => {
  const title = createTitle();
  title.frame(true, 7, false);
  title.leave();
  title.skip();
  assert.equal(title.frame(false, 0.01, false, 0.01), undefined);
  assert.equal(title.frame(true, 0, false)?.pose.breathe, titlePose(0, false).breathe);
  title.leave();
  assert.equal(title.frame(false, 0.01, true, 0.01), undefined);
  title.leave();
  assert.equal(title.frame(false, 0.01, false), undefined, 'the countdown is over');
});
