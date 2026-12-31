import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:4174', viewport: { width: 1280, height: 800 } },
  // Tests run against the production build, which is what stakeholders will open.
  webServer: {
    command: 'npx vite build && npx vite preview --port 4174 --strictPort --bypass-lock',
    url: 'http://localhost:4174',
    reuseExistingServer: false,
  },
});
