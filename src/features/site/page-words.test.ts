import { globSync } from 'node:fs'
import { expect, test } from 'vitest'
import { isTaken } from './page-words'

test('no written page can hide behind a page that the site has itself', () => {
  const own = globSync('src/app/**/{page.tsx,route.ts}')
    .map(
      (file) =>
        file
          .replace(/^src\/app\//, '')
          .split('/')
          .find((part) => !part.startsWith('(')) ?? '',
    )
    .filter((part) => /^[a-z-]+$/.test(part) && part !== 'privacy')
  expect(own).toContain('events')
  expect([...new Set(own)].filter((part) => !isTaken(part))).toEqual([])
  expect(isTaken('events/something')).toBe(true)
})

test('other addresses are free', () => {
  expect(['privacy', 'house-rules', 'rules/events'].filter(isTaken)).toEqual([])
})
