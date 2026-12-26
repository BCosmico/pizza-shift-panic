import assert from 'node:assert/strict';
import test from 'node:test';
import { expression, headNode, SHOCK_TIME, type Mood } from '../src/expression.ts';
import { BEAT_CATCH, DELIVERY_CUT } from '../src/game.ts';
import { closeUpAmount, HEAD_TURN, headTurn } from '../src/delivery-camera.ts';

const mood = (change: Partial<Mood> = {}): Mood => ({ falling: false, crashAge: Infinity, reduced: false, ...change });

test('the courier smirks on the road and until the customer has the box', () => {
  assert.equal(expression(mood()), 'smirk');
  assert.equal(expression(mood({ delivered: 0 })), 'smirk');
  assert.equal(expression(mood({ delivered: BEAT_CATCH - 0.01 })), 'smirk');
});

test('the catch brings the grin, which lasts to the end of the stop', () => {
  for (const delivered of [BEAT_CATCH, DELIVERY_CUT]) assert.equal(expression(mood({ delivered })), 'grin');
  assert.equal(expression(mood({ delivered: 0, reduced: true })), 'grin');
});

test('a crash or a fall shocks, and the smirk comes back', () => {
  assert.equal(expression(mood({ crashAge: 0 })), 'shock');
  assert.equal(expression(mood({ crashAge: SHOCK_TIME })), 'smirk');
  assert.equal(expression(mood({ falling: true })), 'shock');
  assert.equal(expression(mood({ falling: true, delivered: DELIVERY_CUT })), 'shock');
});

test('each face has a node name', () => {
  assert.deepEqual((['smirk', 'grin', 'shock'] as const).map(face => headNode('head.sal', face)),
    ['head.sal', 'head.sal.grin', 'head.sal.shock']);
});

test('the head turns to the camera with the close-up and is straight again when control returns', () => {
  assert.equal(headTurn(1, closeUpAmount(0, 6)), 0);
  assert.equal(headTurn(1, 1), HEAD_TURN);
  assert.equal(headTurn(-1, 1), -HEAD_TURN);
  assert.equal(Math.abs(headTurn(1, closeUpAmount(DELIVERY_CUT, 6))), 0);
});
