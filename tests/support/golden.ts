import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

/** Compare hashes with tests/golden/<name>.json. `npm run test:golden` rewrites the file instead. */
export function assertGolden(name: string, actual: Record<string, string>) {
  const file = new URL(`../golden/${name}.json`, import.meta.url);
  if (process.env.UPDATE_GOLDEN) writeFileSync(file, JSON.stringify(actual, null, 2) + '\n');
  assert.deepEqual(actual, JSON.parse(readFileSync(file, 'utf8')),
    'If this change was meant to alter these, run `npm run test:golden` and review the diff.');
}
