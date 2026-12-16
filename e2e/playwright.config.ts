import { defineConfig, devices } from '@playwright/test'

/**
 * The tests drive the app the way it is deployed: one origin, where the API also serves the built
 * web app. Build the web app first (`pnpm e2e` at the repository root does both).
 *
 * The browsers come from the dev shell (flake.nix); the version of @playwright/test in
 * package.json has to match the one of nixpkgs' playwright-driver.
 */
const port = process.env.E2E_PORT ?? '8799'
const baseURL = `http://localhost:${port}`

export default defineConfig({
  testDir: './tests',
  outputDir: './test-results',
  // One database for the run, and the tests tell a story in order.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: [['list']],
  use: {
    baseURL,
    locale: 'pl-PL',
    timezoneId: 'Europe/Warsaw',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure'
  },
  projects: [
    // The app is used on a phone first.
    { name: 'phone', use: { ...devices['Pixel 7'] } }
  ],
  webServer: {
    command: 'pnpm --filter @baseline/api e2e:server',
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    // Asked to stop, the server shuts its database down and deletes it. Without this Playwright
    // kills it outright; the database then stops by itself a moment later, but leaves its files.
    gracefulShutdown: { signal: 'SIGTERM', timeout: 10_000 },
    timeout: 90_000,
    stdout: 'ignore',
    stderr: 'pipe'
  }
})
