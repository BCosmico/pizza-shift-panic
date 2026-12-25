import assert from 'node:assert/strict';
import test from 'node:test';
import { boxHint, boxTexture, boxTop, closedBoxPicture, prizePicture } from '../src/mystery-fx.ts';
import { createRun } from '../src/game.ts';
import { emptyMystery, eventPrizes, prizes, rollPrize } from '../src/mystery.ts';
import { boxLine, firstBox, oddsLine, prizeText, rarities } from '../src/results.ts';
import { FLAME_CELLS } from '../src/flames.ts';

const painted = (data: Uint8Array) => data.some((value, i) => i % 4 === 3 && value > 0);

test('every prize has a picture, a name and a garage line', () => {
  const flame = new Uint8Array(FLAME_CELLS.width * FLAME_CELLS.height * 4).fill(200);
  for (const rarity of rarities) {
    for (const item of prizes[rarity]) {
      const art = prizePicture({ rarity, ...item }, flame);
      assert.ok(art && painted(art.data), `${item.slot}:${item.id}`);
      assert.equal(art.data.length, art.width * art.height * 4);
      assert.ok(prizeText({ rarity, ...item }).name);
      assert.match(boxLine(item.slot, item.id)!, /^Mystery Boxes · \w+ \d+%$/);
    }
  }
  for (const item of Object.values(eventPrizes)) {
    assert.ok(painted(prizePicture({ rarity: 'rare', ...item })!.data), item.id);
    assert.equal(boxLine(item.slot, item.id), undefined, 'event drops keep their own hint');
  }
  assert.ok(painted(prizePicture({ rarity: 'epic', tips: 600 })!.data));
  assert.deepEqual(prizeText({ rarity: 'epic', tips: 600 }), { rarity: 'Epic', name: '+600 tips', note: 'You have them all' });
  assert.equal(boxLine('box', 'boombox'), 'Mystery Boxes · Epic 10%');
  assert.equal(oddsLine(), 'Common 60% · Rare 28% · Epic 10% · Legendary 2%');
  assert.ok(painted(closedBoxPicture().data) && painted(boxTexture().data));
});

test('only the first box ever says it is yours to keep', () => {
  const none = new Set<string>();
  assert.ok(firstBox({ mystery: emptyMystery(), found: ['outfit:santa'] }));
  for (let roll = 0; roll < 1; roll += 0.09) {
    const { state, prize } = rollPrize(emptyMystery(), none, () => roll);
    assert.ok(!firstBox({ mystery: state, found: [] }), 'waiting');
    assert.ok('id' in prize);
    assert.ok(!firstBox({ mystery: { ...state, unopened: [] }, found: [`${prize.slot}:${prize.id}`] }), 'opened');
  }
});

test('the guidance points at a box just ahead, until it is taken', () => {
  const run = createRun('countdown', 1);
  const box = { distance: 200, offset: 4 };
  run.course = { ...run.course, mystery: box };
  Object.assign(run, { phase: 'run', distance: 150, offset: 0 });
  assert.equal(boxHint(run), '', 'no box on this delivery');
  run.mysteryHere = true;
  assert.equal(boxHint(run), 'MYSTERY BOX →');
  run.offset = 4;
  assert.equal(boxHint(run), 'MYSTERY BOX ↑');
  run.offset = 6;
  assert.equal(boxHint(run), '← MYSTERY BOX');
  run.distance = 100;
  assert.equal(boxHint(run), '', 'still far');
  run.distance = 201;
  assert.equal(boxHint(run), '', 'passed');
  Object.assign(run, { distance: 150, mystery: 'carried' });
  assert.equal(boxHint(run), '');
  assert.ok(boxTop('boombox') > boxTop('gift') && boxTop('gift') > boxTop('chest') && boxTop('chest') > boxTop('kraft'));
});
