import { describe, expect, test } from 'vitest'
import { westernYear, yearChoices, yearName } from './year-name'

test('a club year has a short Nepali name', () => {
  expect(yearName('25-26')).toBe('८२/८३')
  expect(yearName('26-27')).toBe('८३/८४')
  expect(yearName('42-43')).toBe('९९/००')
  expect(westernYear('25-26')).toBe('2025/26')
})

describe('the years that can be added', () => {
  test('the one after the newest comes first, then a gap and the older ones', () => {
    const years = yearChoices(['26-27', '25-26', '23-24'])
    expect(years.slice(0, 4)).toEqual(['27-28', '24-25', '22-23', '21-22'])
    expect(years.at(-1)).toBe('03-04')
  })
  test('never goes below the year 2000', () => {
    expect(yearChoices(['05-06']).at(-1)).toBe('00-01')
  })
  test('the first one is the year that runs now, which starts in July', () => {
    expect(yearChoices([], new Date(2026, 11, 31))[0]).toBe('26-27')
    expect(yearChoices([], new Date(2027, 5, 1))[0]).toBe('26-27')
  })
})
