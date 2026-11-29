import { defineConfig, devices } from '@playwright/test';

const CI = Boolean(process.env['CI']);
/** Its own port: `bun run site:preview` keeps 4321 for looking at the site by hand. */
const PORT = 4322;

/** The website's tests (e2e-site), against the built site served with its own headers (site/static/_headers). */
export default defineConfig({
  testDir: 'e2e-site',
  expect: { timeout: 10_000 },
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: CI ? [['github'], ['list']] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: {
    // built as before the first release, so the tests never depend on GitHub
    command: `bun site/build.ts --offline --out dist-site-test && SITE_DIR=dist-site-test PORT=${PORT} bun site/serve.ts`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
  },
});
