import { defineConfig, devices } from '@playwright/test';

/** Mobile-first: every test runs in a phone-sized portrait viewport using the installed Chrome. */
/** Overridable so parallel checkouts never test each other's dev servers. */
const web = process.env.E2E_WEB_URL ?? 'http://localhost:5173';
const api = process.env.E2E_API_URL ?? 'http://localhost:3001';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  reporter: 'list',
  // One at a time: every spec renders 3D in software GL, and parallel runs starve the CPU into timeouts.
  workers: 1,
  use: {
    ...devices['Pixel 7'],
    channel: 'chrome',
    baseURL: web,
    // The map truck snaps instead of driving, so slow software-GL runs do not wait on animation.
    reducedMotion: 'reduce',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: [
    { command: 'npm run dev', url: web, reuseExistingServer: true, timeout: 60_000 },
    // The co-op server, for the two-player spec.
    { command: 'npm run dev:api', url: `${api}/health`, reuseExistingServer: true, timeout: 60_000 },
  ],
});
