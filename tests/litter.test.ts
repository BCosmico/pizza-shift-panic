import assert from 'node:assert/strict';
import test from 'node:test';
import type { Sprites } from '../src/effects.ts';
import { createLitter, createLitterField, inRange, litterClusters, litterPose, litterSeed, MAX_ACTIVE,
  scatterProgress, SCATTER_DURATION, TRIGGER_RANGE, CLUSTER_PIECES, LITTER_END, LITTER_VIEW_AHEAD,
  LITTER_VIEW_BEHIND } from '../src/litter.ts';
import type { LitterCluster } from '../src/litter.ts';
import { makeCourse, setEventStart, STEP } from '../src/stage.ts';
import type { Run } from '../src/game.ts';

// Hand-picked seeds assume the event sits in the opening; pin it there for this file.
setEventStart(0);

// The world passes FX.scrap, FX.plank, FX.flake (22, 20, 28): paper, cardboard and leaf, no pickup gold or cyan.
const FRAMES = [22, 20, 28];
const ORIGIN = { x: 0, y: 0, z: 0 };
const FLAT = { center: () => 0, elevation: () => 0 };

function recorder() {
  const drawn: { frame: number; x: number; y: number; z: number; size: number; alpha: number; roll: number }[] = [];
  const sprites = {
    add(frame: number, x: number, y: number, z: number, size: number, alpha = 1, roll = 0) {
      drawn.push({ frame, x, y, z, size, alpha, roll });
    },
    draw() {},
    free: () => 600,
  } as unknown as Sprites;
  return { drawn, sprites };
}

const fakeRun = (totalTime: number, offset = 0, airHeight = 0, onRooftop = false) =>
  ({ totalTime, offset, airHeight, onRooftop }) as Run;

test('litter placement is deterministic for a seed and section and independent of route generation', () => {
  const course = makeCourse(3, 42);
  const first = litterClusters(course, FRAMES);
  assert.deepEqual(litterClusters(course, FRAMES), first, 'same course, same litter');
  assert.deepEqual(litterClusters(makeCourse(3, 42), FRAMES), first, 'same seed and section, same litter');
  assert.ok(first.length > 4, 'a stretch carries several clusters');
  // A different seed or section is a different cosmetic seed.
  assert.notEqual(litterSeed(course), litterSeed(makeCourse(3, 43)));
  assert.notEqual(litterSeed(course), litterSeed(makeCourse(4, 42)));
  assert.notDeepEqual(litterClusters(makeCourse(4, 42), FRAMES), first);
});

test('clusters sit on safe kerbs and avoid ramps, pads, hazards and the delivery zone', () => {
  for (const seed of [1, 42, 1234]) {
    for (const section of [0, 1, 5]) {
      const course = makeCourse(section, seed);
      const clusters = litterClusters(course, FRAMES);
      assert.ok(clusters.length >= 4, `seed ${seed} section ${section} has litter`);
      for (const cluster of clusters) {
        assert.ok(cluster.distance >= 40 && cluster.distance <= LITTER_END, 'before the bay');
        assert.ok(cluster.distance < 880, 'clear of the delivery zone');
        const width = course.roadWidth(cluster.distance);
        assert.ok(Math.abs(cluster.offset) < width && Math.abs(cluster.offset) > width - 1, 'at the kerb');
        assert.equal(Math.sign(cluster.offset), cluster.side);
        assert.equal(cluster.pieces.length, CLUSTER_PIECES);
        for (const ramp of course.ramps) {
          assert.ok(cluster.distance < ramp.lip - ramp.length - 20 || cluster.distance > ramp.lip + 8,
            `clear of ramp lip ${ramp.lip}`);
        }
        for (const pad of course.pads) assert.ok(Math.abs(cluster.distance - pad.distance) > 6, 'clear of dash pads');
        for (const hazard of course.hazards) {
          assert.ok(Math.abs(cluster.distance - hazard.distance) >= 9, 'clear of traffic warnings');
        }
        if (course.freight) {
          assert.ok(cluster.distance < course.freight.warning - 8 || cluster.distance > course.freight.distance + 32,
            'clear of the freight warning lane');
        }
        for (const piece of cluster.pieces) {
          assert.ok(FRAMES.includes(piece.frame), 'no pickup gold or cyan cells');
        }
      }
      for (let i = 1; i < clusters.length; i++) {
        assert.ok(clusters[i].distance - clusters[i - 1].distance > 20, 'sparse and ordered');
      }
    }
  }
});

test('a cluster triggers within 2 m and scatters for at most 650 ms', () => {
  assert.equal(TRIGGER_RANGE, 2);
  assert.equal(inRange(100, 98), true);
  assert.equal(inRange(100, 102), true);
  assert.equal(inRange(100, 97.9), false);
  assert.equal(inRange(100, 102.1), false);

  assert.equal(SCATTER_DURATION, 0.65);
  assert.equal(scatterProgress(-0.01), -1);
  assert.equal(scatterProgress(0), 0);
  assert.equal(scatterProgress(SCATTER_DURATION * 0.5), 0.5);
  assert.equal(scatterProgress(SCATTER_DURATION), -1);
  assert.equal(scatterProgress(SCATTER_DURATION + 0.1), -1);
});

test('pieces scatter away from the rider, lift and fade out', () => {
  const piece = { frame: 22, x: 0, z: 0, lift: 0.1, size: 0.6, drift: 1.5, roll: 0, spin: 4 };
  const start = litterPose(piece, 0, 1);
  assert.equal(start.x, 0);
  assert.equal(start.lift, 0.1);
  assert.equal(start.alpha, 1);
  const right = litterPose(piece, 0.5, 1);
  const left = litterPose(piece, 0.5, -1);
  assert.ok(right.x > 0 && left.x < 0, 'pushed to the away side');
  assert.ok(right.lift > piece.lift, 'hops off the road');
  const end = litterPose(piece, 1, 1);
  assert.equal(end.alpha, 0, 'gone by the end of the scatter');
  assert.ok(end.x > right.x);
});

test('resting clusters show ahead and scatter once for at most 650 ms', () => {
  const course = makeCourse(3, 42);
  const cluster = litterClusters(course, FRAMES)[0];
  const { drawn, sprites } = recorder();
  const field = createLitterField([cluster], FLAT, sprites, ORIGIN);
  const run = fakeRun(0);

  // Too far ahead: nothing yet. Close ahead: the four pieces rest at the kerb.
  field.update(run, cluster.distance - LITTER_VIEW_AHEAD - 1, false);
  assert.equal(drawn.length, 0, 'not drawn from far away');
  field.update(run, cluster.distance - 20, false);
  assert.equal(drawn.length, CLUSTER_PIECES, 'resting pieces are drawn before the trigger');
  assert.ok(drawn.every((sprite) => sprite.alpha === 1));
  field.update(run, cluster.distance - 3, false);
  assert.equal(drawn.length, CLUSTER_PIECES * 2, 'still resting outside 2 m');

  // Within 2 m it triggers once, then scatters for at most 650 ms.
  const beforeTrigger = drawn.length;
  field.update(run, cluster.distance - TRIGGER_RANGE, false);
  let frames = 1;
  for (let n = 0; n < 60; n++) {
    run.totalTime += STEP;
    const before = drawn.length;
    field.update(run, cluster.distance - 1, false);
    if (drawn.length > before) frames++;
  }
  assert.ok(frames <= Math.ceil(SCATTER_DURATION / STEP) + 1, 'scatter stops within 650 ms');
  assert.equal(drawn.length - beforeTrigger, frames * CLUSTER_PIECES);
  const scatter = drawn.slice(beforeTrigger);
  assert.ok(scatter.some((sprite) => sprite.alpha < 1), 'fades out');
  assert.notEqual(scatter[CLUSTER_PIECES].x, scatter[0].x, 'first piece moves away from its resting spot');

  // Driving past again does not retrigger the same cluster, and nothing pops behind the rider.
  const settled = drawn.length;
  for (let n = 0; n < 60; n++) {
    run.totalTime += STEP;
    field.update(run, cluster.distance - 1, false);
  }
  assert.equal(drawn.length, settled);

  // A new Run (retry) resets every cluster.
  const retry = fakeRun(0);
  field.update(retry, cluster.distance - 1, false);
  assert.ok(drawn.length > settled, 'retry scatters the litter again');
});

test('passing a cluster while airborne does not trigger it', () => {
  const course = makeCourse(3, 42);
  const cluster = litterClusters(course, FRAMES)[0];
  const { drawn, sprites } = recorder();
  const field = createLitterField([cluster], FLAT, sprites, ORIGIN);
  const run = fakeRun(0, 0, 2.5, false);
  for (let d = cluster.distance - 4; d <= cluster.distance + 4; d++) field.update(run, d, false);
  assert.ok(drawn.length > 0, 'resting pieces were visible underneath');
  assert.ok(drawn.every((sprite) => sprite.alpha === 1), 'no scatter while airborne');
  run.airHeight = 0;
  const before = drawn.length;
  for (let n = 0; n < 20; n++) {
    run.totalTime += STEP;
    field.update(run, cluster.distance + 6 + n * 0.1, false);
  }
  assert.equal(drawn.length, before, 'no late trigger once landed behind it');
});

test('at most two clusters scatter at once, four pieces each', () => {
  const piece = { frame: 20, x: 0, z: 0, lift: 0.08, size: 0.5, drift: 1, roll: 0, spin: 3 };
  const clusters: LitterCluster[] = [0, 0.5, 1, 1.5].map((distance, index) => ({
    distance, offset: 8 * (index % 2 ? -1 : 1), side: index % 2 ? -1 : 1, pieces: [piece, piece, piece, piece],
  }));
  const { drawn, sprites } = recorder();
  const field = createLitterField(clusters, FLAT, sprites, ORIGIN);
  const run = fakeRun(0);
  let frames = 0;
  const seen: number[] = [];
  for (let n = 0; n < 120; n++) {
    run.totalTime += STEP;
    const before = drawn.length;
    field.update(run, 0, false);
    const added = drawn.length - before;
    if (added > 0) {
      frames++;
      seen.push(added);
    }
  }
  assert.equal(drawn.length, frames * MAX_ACTIVE * CLUSTER_PIECES, 'two clusters x four pieces at most');
  assert.ok(seen.every((count) => count === MAX_ACTIVE * CLUSTER_PIECES), 'never more than two clusters at once');
  assert.ok(frames <= Math.ceil(SCATTER_DURATION / STEP) + 1);
  // The clusters over the limit were consumed and never appear later.
  const settled = drawn.length;
  for (let n = 0; n < 60; n++) {
    run.totalTime += STEP;
    field.update(run, 0, false);
  }
  assert.equal(drawn.length, settled);
});

test('reduced motion keeps resting litter still and suppresses the scatter', () => {
  const course = makeCourse(3, 42);
  const cluster = litterClusters(course, FRAMES)[0];
  const { drawn, sprites } = recorder();
  const field = createLitterField([cluster], FLAT, sprites, ORIGIN);
  const run = fakeRun(0);
  for (let n = 0; n < 30; n++) {
    run.totalTime += STEP;
    field.update(run, cluster.distance, true);
  }
  assert.equal(drawn.length, 30 * CLUSTER_PIECES, 'pieces stay at rest frame after frame');
  assert.ok(drawn.every((sprite) => sprite.alpha === 1));
  // Past the view window the resting pieces are simply dropped.
  const settled = drawn.length;
  field.update(run, cluster.distance + LITTER_VIEW_BEHIND + 1, true);
  assert.equal(drawn.length, settled);
});

test('a disposed field (its stretch streamed out) draws nothing, even for a new run', () => {
  const course = makeCourse(3, 42);
  const cluster = litterClusters(course, FRAMES)[0];
  const { drawn, sprites } = recorder();
  const field = createLitterField([cluster], FLAT, sprites, ORIGIN);
  const run = fakeRun(0);
  field.update(run, cluster.distance - TRIGGER_RANGE, false);
  assert.ok(drawn.length > 0);
  field.dispose();
  const settled = drawn.length;
  field.update(run, cluster.distance - 1, false);
  field.update(fakeRun(0), cluster.distance - 20, false);
  assert.equal(drawn.length, settled);
});
