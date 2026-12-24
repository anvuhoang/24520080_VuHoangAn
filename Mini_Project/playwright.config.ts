// playwright.config.ts — end-to-end and accessibility tests against the local stack of tests/e2e/stack.ts.
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '*.spec.ts',
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env['CI']),
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'retain-on-failure',
    // locally the installed Chrome is used; CI installs Playwright's Chromium
    ...(process.env['CI'] ? {} : { channel: 'chrome' }),
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: { command: 'node tests/e2e/stack.ts', url: 'http://127.0.0.1:4173', timeout: 240_000, reuseExistingServer: false },
});
