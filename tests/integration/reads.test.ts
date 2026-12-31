import { expect, test } from 'vitest'
import { searchSite } from '@/features/search/queries'
import { everyRead, openEverywhere } from '../support/reads'

// tests/replay records what this file asks for, so GitHub can build without a database.

test('every item in a list can be opened', async () => {
  const read = async () => {
    const { lists, items, ...rest } = await everyRead()
    const lost = Object.entries(lists).flatMap(([kind, list]) =>
      list.filter((_, n) => items[kind as keyof typeof items][n] === null).map(({ slug }) => slug),
    )
    return { lost, ...rest }
  }
  const { lost, strip, settings } = await read()
  // Another test may take its own row off the site between the list and the item. A real one stays lost.
  let stillLost = lost
  for (let again = 0; again < 3 && stillLost.length; again += 1) {
    const now = await read()
    stillLost = stillLost.filter((slug) => now.lost.includes(slug))
  }
  expect(stillLost).toEqual([])
  // An admin may have switched it off.
  if (strip) expect(strip.emptyText).toBeTruthy()
  expect(settings.discordUrl).toMatch(/^https:\/\/discord\.gg\//)
})

test('an unknown address gives nothing', async () => {
  expect(await openEverywhere('no-such-thing')).toEqual(Array(6).fill(null))
})

test.each(['python', 'git', 'website', 'chautari', 'no-such-thing'])(
  'search for %s',
  async (words) => expect(Array.isArray(await searchSite(words))).toBe(true),
)
