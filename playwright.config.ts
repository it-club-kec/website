import { defineConfig, devices } from '@playwright/test'

const port = Number(process.env.PORT ?? 3100)
const everyBrowser = process.env.BROWSERS === 'all'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  // Tests tagged @db write to the database. tests/replay/server.mjs has none.
  grepInvert: process.env.SUPABASE_REPLAY ? /@db/ : undefined,
  // GitHub's computers are slow. A test that passes only the second time is listed as flaky.
  retries: process.env.CI ? 1 : 0,
  timeout: process.env.CI ? 60_000 : 30_000,
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    locale: 'en-GB',
    timezoneId: 'Asia/Kathmandu',
  },
  webServer: {
    command: `pnpm next start -p ${port}`,
    port,
    reuseExistingServer: false,
  },
  projects: [
    { name: 'computer', use: devices['Desktop Chrome'] },
    { name: 'phone', use: devices['Pixel 7'] },
    ...(everyBrowser
      ? [
          { name: 'firefox', use: devices['Desktop Firefox'] },
          { name: 'safari', use: devices['Desktop Safari'] },
          { name: 'iphone', use: devices['iPhone 15'] },
        ]
      : []),
  ],
})
