import { defineConfig } from '@playwright/test';

/**
 * Runs the order journeys against a running Appwrite: `npm run test:live`.
 * It creates orders there, so reset the data afterwards, and never run it during a review.
 */
if (!process.env.DEMO_PASSWORD || !process.env.LIVE_URL) throw new Error('Set LIVE_URL and DEMO_PASSWORD first. See docs/APPWRITE.md.');

export default defineConfig({
  testDir: 'tests',
  testMatch: ['e2e/journeys.spec.ts', 'live/*.spec.ts'],
  // A reload signs you out where the browser blocks Appwrite's cookie, so the refresh journey cannot run here.
  grepInvert: /survives a refresh/,
  // Everyone shares one set of data here.
  workers: 1,
  reporter: 'list',
  use: { baseURL: process.env.LIVE_URL, viewport: { width: 1280, height: 800 } },
});
