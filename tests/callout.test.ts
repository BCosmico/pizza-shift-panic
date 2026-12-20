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
