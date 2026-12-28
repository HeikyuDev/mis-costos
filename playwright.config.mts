import { defineConfig } from '@playwright/test';

/** Runs against `npm run build:web`. Every test starts with an empty database of its own. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  timeout: 45_000,
  expect: { timeout: 8000 },
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL: 'http://127.0.0.1:4173', locale: 'es-AR', hasTouch: true, actionTimeout: 8000, trace: 'retain-on-failure' },
  projects: [
    { name: 'light 390', use: { viewport: { width: 390, height: 844 }, colorScheme: 'light' } },
    { name: 'dark 320', use: { viewport: { width: 320, height: 640 }, colorScheme: 'dark' } },
  ],
  webServer: { command: 'node e2e/server.mjs', url: 'http://127.0.0.1:4173', reuseExistingServer: false },
});
