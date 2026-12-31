import { readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'
import { madeUpEnv } from './tests/support/made-up-env.mjs'

const alias = {
  '@': fileURLToPath(new URL('./src', import.meta.url)),
  'server-only': fileURLToPath(new URL('./tests/support/empty.ts', import.meta.url)),
}

const integration = {
  environment: 'node' as const,
  globalSetup: ['tests/support/leftovers.ts'],
  setupFiles: ['tests/support/integration.ts', 'tests/support/request.ts'],
  testTimeout: 15_000,
}

/**
 * Files that send emails share one queue and one count of the day. Files that borrow the site
 * settings or close Dristi switch things off that others need.
 */
const oneByOne = readdirSync('tests/integration')
  .map((name) => `tests/integration/${name}`)
  .filter(
    (path) =>
      path.endsWith('.test.ts') &&
      /giveBackQuota|borrowSettings|giveBackDristi/.test(readFileSync(path, 'utf8')),
  )

export default defineConfig({
  resolve: { alias },
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          environment: 'node',
          env: madeUpEnv,
          include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts'],
        },
      },
      {
        extends: true,
        test: {
          name: 'component',
          environment: 'jsdom',
          include: ['src/**/*.test.tsx'],
          setupFiles: ['tests/support/component.ts'],
        },
      },
      {
        extends: true,
        test: {
          ...integration,
          name: 'integration',
          include: ['src/**/*.integration.ts', 'tests/integration/**/*.test.ts'],
          exclude: oneByOne,
        },
      },
      {
        extends: true,
        test: {
          ...integration,
          name: 'integration-one-by-one',
          include: oneByOne,
          globalSetup: [...integration.globalSetup, 'tests/support/queue.ts'],
          // One file after another, and after all others.
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        test: {
          name: 'load',
          environment: 'node',
          include: ['tests/load/**/*.test.ts'],
          setupFiles: ['tests/support/integration.ts'],
        },
      },
    ],
  },
})
