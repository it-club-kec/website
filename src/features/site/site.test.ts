import { expect, test } from 'vitest'
import { isOn } from './site'

const start = '2027-02-14T09:00:00+05:45'
const end = '2027-02-14T17:00:00+05:45'

test.each([
  ['before it starts', start, end, Date.parse(start) - 1, false],
  ['the second it starts', start, end, Date.parse(start), true],
  ['the second it ends', start, end, Date.parse(end), false],
  ['without a start', null, end, 0, true],
  ['without an end', start, null, Date.parse('2099-01-01'), true],
  ['without any time', null, null, 0, true],
])('%s', (_, startsAt, endsAt, now, shown) => expect(isOn({ startsAt, endsAt }, now)).toBe(shown))
