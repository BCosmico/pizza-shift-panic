import { spawnSync } from 'node:child_process';

const { status } = spawnSync(process.execPath, ['--test', 'tests/market.test.ts', 'tests/visual-polish.test.ts'],
  { stdio: 'inherit', env: { ...process.env, UPDATE_GOLDEN: '1' } });
process.exit(status ?? 1);
