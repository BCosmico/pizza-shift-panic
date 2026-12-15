import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 35_000,
  // One worker: parallel browsers starve software WebGL, so the real-time frame and audio waits miss their
  // windows (v0.23.0: 5 failures with six workers, all passing with one). Override with --workers if needed.
  workers: 1,
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: ['--enable-unsafe-swiftshader'] } } },
    { name: 'firefox', use: { browserName: 'firefox', launchOptions: {
      firefoxUserPrefs: { 'webgl.force-enabled': true },
    } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    timeout: 40_000,
  },
});
