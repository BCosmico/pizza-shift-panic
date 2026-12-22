import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CRANE_LANE, CRANE_RADIUS, CRANE_REACH, CRANE_RIDER_TOP, craneBall, eventTarget, makeCourse, setEventStart,
} from '../src/stage.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file.
setEventStart(0);

const craneCourse = (section: number, seed: number) => makeCourse(section, seed, undefined, 'wreckingBall');

test('crane layout is deterministic per seed and both sides occur across seeds', () => {
  for (const seed of [0, 1, 9, 1250]) {
    for (const section of [0, 3]) {
      assert.deepEqual(craneCourse(section, seed).crane, craneCourse(section, seed).crane, `seed ${seed}, section ${section}`);
    }
  }
  const sides = new Set<number>();
  for (let seed = 0; seed <= 40; seed++) sides.add(craneCourse(0, seed).crane!.side);
  assert.deepEqual([...sides].sort(), [-1, 1], 'both sides occur over seeds 0 to 40');
});

test('wrecking ball course carries only the crane event with two opposite passes', () => {
  for (let seed = 0; seed <= 40; seed++) {
    for (const section of [0, 3]) {
      const course = craneCourse(section, seed);
      assert.equal(course.event, 'wreckingBall', `seed ${seed}, section ${section}`);
      const crane = course.crane;
      assert.ok(crane, `crane defined for seed ${seed}, section ${section}`);
      assert.equal(course.truck, undefined);
      assert.equal(course.collapse, undefined);
      assert.equal(course.flood, undefined);
      assert.equal(course.helicopter, undefined);
      assert.equal(course.bridge, undefined);
      assert.equal(crane.warning, 20);
      assert.equal(crane.cable, 13);
      assert.equal(crane.radius, CRANE_RADIUS);
      assert.equal(crane.passes.length, 2);
      const [first, second] = crane.passes;
      assert.equal(first.distance, 90);
      assert.equal(second.distance, 165);
      assert.equal(first.side, crane.side);
      assert.equal(second.side, -crane.side);
      assert.notEqual(first.side, second.side, 'passes are on opposite sides');
    }
  }
});

test('the ball is only low over the marked half of the road', () => {
  for (let seed = 0; seed <= 20; seed++) {
    const crane = craneCourse(0, seed).crane!;
    for (let distance = 0; distance <= 220; distance += 0.25) {
      const ball = craneBall(crane, distance);
      if (ball.height - CRANE_RADIUS < CRANE_RIDER_TOP) {
        assert.equal(Math.sign(ball.offset), crane.passes[ball.index].side, `seed ${seed}, distance ${distance}`);
      }
    }
  }
});

test('the ball clears the rider wherever it crosses the centre line', () => {
  for (let seed = 0; seed <= 20; seed++) {
    const crane = craneCourse(0, seed).crane!;
    for (let distance = 0; distance <= 220; distance += 0.25) {
      const ball = craneBall(crane, distance);
      if (Math.abs(ball.offset) < 0.3) {
        assert.ok(ball.height - CRANE_RADIUS > CRANE_RIDER_TOP, `seed ${seed}, distance ${distance}`);
      }
    }
  }
});

test('the ball sits at the reach of the marked half at each pass distance', () => {
  for (let seed = 0; seed <= 20; seed++) {
    const crane = craneCourse(0, seed).crane!;
    for (const pass of crane.passes) {
      const ball = craneBall(crane, pass.distance);
      const diff = ball.offset - pass.side * CRANE_REACH;
      assert.ok(Math.abs(diff) < 1e-6, `seed ${seed}, pass at ${pass.distance}: offset ${ball.offset}`);
      assert.ok(ball.height < CRANE_RIDER_TOP + CRANE_RADIUS, `seed ${seed}, pass at ${pass.distance}: height ${ball.height}`);
    }
  }
});

test('the cable keeps its fixed length for every rider distance', () => {
  for (let seed = 0; seed <= 20; seed++) {
    const crane = craneCourse(0, seed).crane!;
    for (let distance = 0; distance <= 220; distance += 0.5) {
      const ball = craneBall(crane, distance);
      const length = Math.hypot(ball.offset - ball.pivot.offset, ball.pivot.height - ball.height);
      assert.ok(Math.abs(length - crane.cable) < 1e-6, `seed ${seed}, distance ${distance}: cable ${length}`);
    }
  }
});

test('event guidance steers away from the marked half and never jumps', () => {
  for (let seed = 0; seed <= 20; seed++) {
    const course = craneCourse(0, seed);
    const crane = course.crane!;
    const early = eventTarget(course, 30);
    assert.ok(early, `seed ${seed}: guidance exists at 30`);
    assert.ok(Math.abs(early.offset - (-crane.passes[0].side * CRANE_LANE)) < 1e-6, `seed ${seed}: early offset ${early.offset}`);
    const middle = eventTarget(course, 120);
    assert.ok(middle, `seed ${seed}: guidance exists at 120`);
    assert.ok(Math.abs(middle.offset - (-crane.passes[1].side * CRANE_LANE)) < 1e-6, `seed ${seed}: middle offset ${middle.offset}`);
    assert.equal(eventTarget(course, 200), undefined, `seed ${seed}: no guidance past the second pass`);
    for (let distance = 0; distance <= 220; distance += 1) {
      const target = eventTarget(course, distance);
      assert.ok(!target || target.jump !== true, `seed ${seed}, distance ${distance}: jump requested`);
    }
  }
});
