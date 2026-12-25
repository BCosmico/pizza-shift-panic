import assert from 'node:assert/strict';
import test from 'node:test';
import { createCallout } from '../src/callout.ts';

test('warnings suppress promotion text and sound in either order for their whole lifetime', () => {
  for (const first of [true, false]) {
    const hud = createCallout();
    const sounds: number[] = [];
    const play = (tier: number) => sounds.push(tier);
    const promote = (time: number) => hud.show(time, 'near', 'CLOSE CALL', false,
      { count: 10, base: 150, points: 750, previousTier: 4, tier: 5 });
    if (first) promote(0);
    hud.show(0, 'truckWarning', 'ONCOMING TRUCK!', false);
    if (!first) promote(0);
    hud.finishTick(10, play);
    promote(1.99);
    hud.finishTick(10, play);
    assert.equal(hud.text, 'ONCOMING TRUCK!');
    assert.deepEqual(sounds, []);
    promote(2);
    hud.finishTick(10, play);
    assert.equal(hud.text, 'PIZZA INFERNO! +750');
    assert.deepEqual(sounds, [5]);
  }
});

test('same-frame cues preserve paid values and a break cancels pending accents', () => {
  const hud = createCallout();
  hud.show(1, 'freightClear', 'CLEAR!', false, { count: 2, base: 300, points: 450, previousTier: 1, tier: 1.5 });
  hud.show(1, 'pad', 'HOT STRIP!', false);
  assert.equal(hud.text, 'CLEAR! +450');
  hud.show(1, 'hit', 'WIPEOUT!', true);
  hud.finishTick(0, () => assert.fail('Unexpected promotion'));
  assert.equal(hud.text, 'WIPEOUT!');
  hud.reset();
  hud.show(0, 'truckClear', 'TRUCK CLEARED!', false, { count: 1, base: 0, points: 0, previousTier: 1, tier: 1 });
  assert.equal(hud.text, 'TRUCK CLEARED!');
});

test('turbo ignition shows no callout and leaves the one on screen alone', () => {
  const hud = createCallout();
  hud.show(0, 'boost', '', false);
  assert.equal(hud.text, '');
  assert.equal(hud.until, 0);
  hud.show(1, 'near', 'CLOSE CALL', false, { count: 1, base: 150, points: 150, previousTier: 1, tier: 1 });
  const until = hud.until;
  hud.show(1, 'boost', '', false);
  assert.equal(hud.text, 'CLOSE CALL +150');
  assert.equal(hud.until, until);
});

test('Super Turbo keeps the callout over the award that lit it, but not over a warning or a crash', () => {
  const award = { count: 1, base: 150, points: 150, previousTier: 1, tier: 1 };
  for (const superFirst of [true, false]) {
    const hud = createCallout();
    if (!superFirst) hud.show(1, 'near', 'CLOSE CALL', false, award);
    hud.show(1, 'superTurbo', 'SUPER TURBO!', false);
    if (superFirst) hud.show(1, 'land', 'LANDING BOOST!', false, award);
    assert.equal(hud.text, 'SUPER TURBO!');
    hud.show(1, 'hit', 'WIPEOUT!', true);
    assert.equal(hud.text, 'WIPEOUT!');
  }
  for (const superFirst of [true, false]) {
    const hud = createCallout();
    if (superFirst) hud.show(1, 'superTurbo', 'SUPER TURBO!', false);
    hud.show(1, 'trainClear', 'TRAIN JUMPED!', false, award);
    if (!superFirst) hud.show(1, 'superTurbo', 'SUPER TURBO!', false);
    assert.equal(hud.text, 'TRAIN JUMPED! +150', 'an event clear keeps its words');
  }
  const warned = createCallout();
  warned.show(1, 'truckWarning', 'ONCOMING TRUCK!', false);
  warned.show(1.5, 'superTurbo', 'SUPER TURBO!', false);
  assert.equal(warned.text, 'ONCOMING TRUCK!');
});
