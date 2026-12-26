import { defineConfig, devices } from '@playwright/test';

/** Mobile-first: every test runs in a phone-sized portrait viewport using the installed Chrome. */
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 90_000,
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    channel: 'chrome',
    baseURL: 'http://localhost:5173',
    launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] },
  },
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
