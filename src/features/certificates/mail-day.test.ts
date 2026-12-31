import { describe, expect, it } from 'vitest'
import { dayWords, daysUntilSent } from './mail-day'

const limits = { all: 100, keptForAccounts: 5, bulk: 70 }
const days = (used: number, bulk: number, ahead: number, more = 0) =>
  daysUntilSent({ used, bulk, ahead }, limits, more)

describe('the day of the last certificate', () => {
  it.each([
    [0, 0, 0, 70, 0],
    [0, 0, 0, 71, 1],
    [70, 70, 16, 0, 1],
    [0, 0, 0, 300, 4],
    [70, 70, 0, 140, 2],
    // Other emails can use up the day too.
    [90, 0, 0, 5, 0],
    [90, 0, 0, 6, 1],
    [100, 0, 0, 1, 1],
    [100, 70, 0, 0, 0],
  ])('%i used, %i of them to many people, %i in front and %i new: day %i', (...numbers) => {
    const [used, bulk, ahead, more, day] = numbers as [number, number, number, number, number]
    expect(days(used, bulk, ahead, more)).toBe(day)
  })

  it('says it in words', () => {
    const now = Date.parse('2026-12-25T08:00:00Z')
    expect(dayWords(0, now)).toBe('today')
    expect(dayWords(1, now)).toBe('tomorrow morning')
    expect(dayWords(3, now)).toBe('on 28 December 2026')
  })
})
