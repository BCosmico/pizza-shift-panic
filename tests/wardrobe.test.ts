import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { catalog } from '../src/unlocks.ts';
import { hats, wear } from '../src/wardrobe.ts';

const glb = readFileSync(new URL('../src/assets/wardrobe.glb', import.meta.url));
const nodes: string[] = JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString()).nodes.map((n: { name: string }) => n.name);
const riders = catalog.rider.map(item => item.id);
const headgear = [...new Set([...catalog.helmet.map(item => item.id), ...hats])];
const look = (rider: string, helmet = 'plain', outfit = 'own') => wear({ rider, helmet, outfit });

test('every look names only nodes the wardrobe has, and every node is worn by some look', () => {
  const used = new Set<string>();
  for (const rider of riders) for (const helmet of headgear) for (const outfit of catalog.outfit) {
    for (const name of Object.values(look(rider, helmet, outfit.id).nodes)) {
      assert.ok(nodes.includes(name), `${rider} ${helmet} ${outfit.id}: ${name}`);
      used.add(name);
    }
  }
  assert.deepEqual(nodes.filter(name => !used.has(name)), []);
});

test("a rider's own look is a helmet, a cap or just the hair", () => {
  assert.deepEqual(look('marco'), { rider: 'marco', shape: 'regular', helmet: 'stock', nodes: {} });
  assert.equal(look('roxy').helmet, 'rider');
  assert.equal(look('luna').helmet, 'rider');
  assert.equal(look('bianca').nodes.hat, 'hat.cap');
  assert.equal(look('bianca').helmet, undefined);
  assert.equal(look('kenji').helmet, undefined);
  assert.equal(look('kenji').nodes.hair, 'hair.kenji');
});

test('hair is full only bare-headed, and its swinging part stays with both', () => {
  for (const rider of riders) {
    assert.equal(look(rider, 'none').nodes.hair, `hair.${rider}`);
    assert.equal(look(rider, 'viking').nodes.hair, `hair.${rider}.flat`);
  }
  assert.equal(look('roxy', 'none').nodes.hairSwing, 'hair.roxy.swing');
  assert.equal(look('roxy', 'viking').nodes.hairSwing, 'hair.roxy.swing');
});

test('a helmet keeps the courier node, a hat hides it, and the extra shapes go over it', () => {
  assert.equal(look('sal', 'bolt').helmet, 'stock');
  assert.equal(look('sal', 'checker').helmet, 'item');
  assert.equal(look('sal', 'chef').helmet, undefined);
  // The dino and shark headgear wear their own painted helmet under the spikes or fin.
  assert.equal(look('sal', 'dino').helmet, 'item');
  assert.equal(look('luna', 'shark').helmet, 'item');
  assert.equal(look('sal', 'dino').nodes.hat, 'hat.dino');
  // The dino outfit's spikes show whatever the headgear.
  assert.equal(look('sal', 'dino').nodes.back, undefined);
  assert.equal(look('sal', 'plain', 'dino').nodes.back, 'back.dino');
  assert.equal(look('sal', 'shark', 'dino').nodes.back, 'back.dino');
  assert.equal(look('sal', 'shark').nodes.back, undefined);
  // Marco's head already carries what shows under a helmet.
  assert.equal(look('marco', 'checker').nodes.hair, undefined);
  assert.equal(look('marco', 'chef').nodes.hair, 'hair.marco.flat');
});

test('beards show unless a mask or Santa covers them', () => {
  assert.equal(look('sal').nodes.face, 'face.sal');
  assert.equal(look('viggo', 'chef', 'bee').nodes.face, 'face.viggo');
  assert.equal(look('viggo', 'santa').nodes.face, 'face.santa');
  assert.equal(look('roxy', 'santa').nodes.face, 'face.santa');
  for (const outfit of ['ninja', 'robot', 'astro', 'bones']) {
    assert.equal(look('viggo', 'none', outfit).nodes.face, undefined, outfit);
    assert.equal(look('viggo', 'santa', outfit).nodes.face, undefined, outfit);
  }
});

test('bodies take the rider shape, and unknown riders are Marco', () => {
  assert.equal(look('roxy').shape, 'slim');
  assert.equal(look('sal').shape, 'wide');
  assert.equal(look('viggo').shape, 'broad');
  assert.deepEqual(look('nobody'), look('marco'));
});
