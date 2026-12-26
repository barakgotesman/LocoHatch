import { defineConfig, devices } from '@playwright/test';

/** Mobile-first: every test runs in a phone-sized portrait viewport using the installed Chrome. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  reporter: 'list',
  // One at a time: every spec renders 3D in software GL, and parallel runs starve the CPU into timeouts.
  workers: 1,
  use: {
    ...devices['Pixel 7'],
    channel: 'chrome',
    baseURL: 'http://localhost:5173',
    // The map truck snaps instead of driving, so slow software-GL runs do not wait on animation.
    reducedMotion: 'reduce',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: [
    { command: 'pnpm dev', url: 'http://localhost:5173', reuseExistingServer: true, timeout: 60_000 },
    // The co-op server, for the two-player spec.
    { command: 'pnpm dev:api', url: 'http://localhost:3001/health', reuseExistingServer: true, timeout: 60_000 },
  ],
});
