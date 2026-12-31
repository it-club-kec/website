import { expect, test } from 'vitest'
import { noticeStatus } from './notice-words'

const notice = {
  state: 'published' as const,
  startsAt: '2027-02-14T04:15:00Z',
  endsAt: '2027-02-15T04:15:00Z',
}

test.each([
  ['2027-02-14T04:14:59Z', 'planned'],
  ['2027-02-14T04:15:00Z', 'on'],
  ['2027-02-15T04:14:59Z', 'on'],
  ['2027-02-15T04:15:00Z', 'ended'],
])('at %s it is %s, and a draft stays a draft', (now, status) => {
  expect(noticeStatus(notice, Date.parse(now))).toBe(status)
  expect(noticeStatus({ ...notice, state: 'draft' }, Date.parse(now))).toBe('draft')
})
