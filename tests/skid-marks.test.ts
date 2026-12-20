import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CONNECTOR, createRibbon, FADE, inConnector, MAX_GAP, onBayPad, SEGMENTS,
} from '../src/skid-marks.ts';
import { BAY_SCORE_END, BAY_SCORE_START, DELIVERY_HALF_WIDTH, TRACK_END } from '../src/stage.ts';

const road = {};
function skid(ribbon: ReturnType<typeof createRibbon>, from: number, to: number, context: unknown = road, step = 0.4) {
  for (let z = from; z <= to; z += step) ribbon.sample(1, 0, z, context, z);
}

test('a skid joins samples into segments from one preallocated pool of 48', () => {
  const ribbon = createRibbon();
  assert.equal(ribbon.capacity, SEGMENTS);
  assert.equal(SEGMENTS, 48);
  const positions = ribbon.positions;
  skid(ribbon, 100, 105);
  assert.ok(ribbon.live > 5 && ribbon.live <= SEGMENTS);
  // Far more samples than the pool holds: it wraps instead of growing.
  skid(ribbon, 200, 400);
  assert.equal(ribbon.live, SEGMENTS);
  assert.equal(ribbon.positions, positions, 'same buffers throughout');
  assert.equal(ribbon.positions.length, SEGMENTS * 12);
  assert.equal(ribbon.colors.length, SEGMENTS * 16);
});

test('the ribbon tapers in and fades out over 1.5 seconds', () => {
  const ribbon = createRibbon();
  skid(ribbon, 100, 103);
  const width = (slot: number) => Math.hypot(ribbon.positions[slot * 12] - ribbon.positions[slot * 12 + 3], ribbon.positions[slot * 12 + 2] - ribbon.positions[slot * 12 + 5]);
  assert.ok(width(0) < width(4), 'starts as a thin line');
  const before = ribbon.live;
  ribbon.update(FADE / 2);
  assert.equal(ribbon.live, before);
  assert.ok(Math.abs(ribbon.alpha(0) - 0.55 * 0.5) < 1e-6, 'half faded at 0.75 s');
  ribbon.update(FADE / 2 + 0.01);
  assert.equal(ribbon.live, 0, 'gone after 1.5 s');
  assert.equal(ribbon.alpha(0), 0);
  assert.ok(ribbon.positions.every(v => v === 0), 'collapsed to nothing');
  // Faded slots are reused.
  skid(ribbon, 10, 12);
  assert.ok(ribbon.live > 0);
});

test('fading follows elapsed time, whatever the frame rate', () => {
  for (const hz of [30, 120]) {
    const ribbon = createRibbon();
    skid(ribbon, 100, 102);
    for (let t = 0; t < FADE - 0.02; t += 1 / hz) ribbon.update(1 / hz);
    assert.ok(ribbon.live > 0, `${hz} Hz still visible just before 1.5 s`);
    for (let t = 0; t < 0.1; t += 1 / hz) ribbon.update(1 / hz);
    assert.equal(ribbon.live, 0, `${hz} Hz gone just after`);
  }
});

test('the ribbon breaks at a jump, a deck or section change, a recovery and a teleport', () => {
  const countFrom = (act: (ribbon: ReturnType<typeof createRibbon>) => void) => {
    const ribbon = createRibbon();
    skid(ribbon, 100, 102);
    const before = ribbon.live;
    act(ribbon);
    return ribbon.live - before;
  };
  // Continuing the skid adds segments joined to the last sample.
  assert.ok(countFrom(r => skid(r, 102.4, 103)) > 0);
  // Airborne: the caller breaks, so the first sample after landing joins nothing.
  assert.equal(countFrom(r => { r.breakChain(); r.sample(1, 0, 130, road, 130); }), 0);
  assert.equal(countFrom(r => { r.sample(1, 0, 102.4, {}, 102.4); }), 0, 'new stretch or deck context');
  assert.equal(countFrom(r => { r.sample(1, 0, 60, road, 60); }), 0, 'recovery moves back along the course');
  assert.equal(countFrom(r => { r.sample(1, 0, 102 + MAX_GAP + 1, road, 102 + MAX_GAP + 1); }), 0, 'a gap too wide to bridge');
  // After the break the next samples start a fresh ribbon.
  const ribbon = createRibbon();
  skid(ribbon, 100, 102);
  ribbon.breakChain();
  const live = ribbon.live;
  ribbon.sample(1, 0, 150, road, 150);
  assert.equal(ribbon.live, live);
  ribbon.sample(1, 0, 150.5, road, 150.5);
  assert.equal(ribbon.live, live + 1);
});

test('a landing stamp is one short static mark and breaks the ribbon', () => {
  const ribbon = createRibbon();
  skid(ribbon, 100, 102);
  const live = ribbon.live;
  assert.ok(ribbon.stamp(1, 0, 130, 0, 1, 0.8));
  assert.equal(ribbon.live, live + 1);
  ribbon.sample(1, 0, 130.5, road, 130.5);
  assert.equal(ribbon.live, live + 1, 'nothing joined to the stamp');
});

test('reset clears the pool without replacing it', () => {
  const ribbon = createRibbon();
  const positions = ribbon.positions;
  skid(ribbon, 0, 100);
  ribbon.reset();
  assert.equal(ribbon.live, 0);
  assert.equal(ribbon.positions, positions);
  assert.ok(ribbon.positions.every(v => v === 0));
});

test('marks stay off the gold pad and out of the tunnel connector', () => {
  const offset = 4;
  assert.equal(onBayPad(BAY_SCORE_START + 10, offset, offset), true);
  assert.equal(onBayPad(BAY_SCORE_START + 10, offset + DELIVERY_HALF_WIDTH + 0.2, offset), true, 'the swung rear is still on the paint');
  assert.equal(onBayPad(BAY_SCORE_START + 10, offset - 4, offset), false, 'the other lane');
  assert.equal(onBayPad(BAY_SCORE_START - 5, offset, offset), false);
  assert.equal(onBayPad(BAY_SCORE_END + 5, offset, offset), false);
  assert.equal(inConnector(TRACK_END - CONNECTOR + 1), true);
  assert.equal(inConnector(5), true);
  assert.equal(inConnector(500), false);
});
