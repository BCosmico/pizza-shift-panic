import { defineConfig } from '@playwright/test';

// SwiftShader renders on the CPU, so parallel browsers starve each other and real-time waits miss their windows. On
// Windows, Chromium draws on the GPU instead, which makes the suite about four times faster with four workers. Set
// E2E_SOFTWARE=1 for the software renderer.
const gpu = process.platform === 'win32' && !process.env.E2E_SOFTWARE;
const chromiumArgs = gpu ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--enable-unsafe-swiftshader'];

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 35_000,
  workers: gpu ? 4 : 1,
  use: { baseURL: 'http://localhost:4173' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', launchOptions: { args: chromiumArgs } } },
    // Firefox only checks what differs between engines: rendering, input, audio, storage and embedding. Chromium runs
    // every spec.
    { name: 'firefox', testMatch: /(browser|portal)\.spec\.ts/, use: { browserName: 'firefox', launchOptions: {
      firefoxUserPrefs: { 'webgl.force-enabled': true },
    } } },
  ],
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    timeout: 40_000,
  },
});
