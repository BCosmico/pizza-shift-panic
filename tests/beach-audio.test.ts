import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// The browser mixer reads these offsets from the rendered bank. Run `npm run audio` after editing a sound.
const clips = JSON.parse(readFileSync(new URL('../src/assets/audio/clips.json', import.meta.url), 'utf8'));
const render = readFileSync(new URL('../art/audio/render.mjs', import.meta.url), 'utf8');
const readme = readFileSync(new URL('../art/audio/README.md', import.meta.url), 'utf8');

test('the beach cues, gull call and surf bed are in the effects bank', () => {
  const effects = clips.effects as Record<string, [number, number]>;
  for (const name of ['busPullout', 'ballBoing', 'sand', 'gull', 'surfLoop']) assert.ok(effects[name], name);
  assert.ok(effects.busPullout[1] > 1 && effects.busPullout[1] < 2, 'air release plus two toots');
  assert.ok(effects.ballBoing[1] < .6 && effects.sand[1] < .5, 'short one-shots');
  assert.ok(effects.surfLoop[1] >= 4, 'a long surf loop does not repeat audibly');
});

test('no two clips overlap in the bank', () => {
  const spans = Object.values(clips.effects as Record<string, [number, number]>).sort((a, b) => a[0] - b[0]);
  spans.forEach(([start, length], i) => {
    if (i) assert.ok(start >= spans[i - 1][0] + spans[i - 1][1], 'clip at ' + start);
  });
});

test('every recording rendered into the bank is credited in the audio guide', () => {
  for (const [, file] of render.matchAll(/'\.\/([\w-]+\.mp3)'/g)) assert.ok(readme.includes(file), file);
});

test('the Slice Trail cues are in the effects bank', () => {
  const effects = clips.effects as Record<string, [number, number]>;
  for (const name of ['sliceRamp', 'slice', 'sliceSet']) assert.ok(effects[name], name);
  assert.ok(effects.slice[1] < .4, 'short enough for slices taken close together');
});
