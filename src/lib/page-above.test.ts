import { expect, test } from 'vitest'
import { pageAbove } from './page-above'

test.each([
  ['/', null],
  ['/dashboard', null],
  ['/events', '/'],
  ['/events/talk-night', '/events'],
  ['/news/leave', '/'],
  ['/guides/topic/web', '/guides'],
  ['/guides/topic/web/2', '/guides'],
  ['/dristi/ctf/a-flag', '/dristi/ctf'],
  ['/dashboard/events', '/dashboard'],
  ['/dashboard/events/7/emails', '/dashboard/events/7'],
  ['/dashboard/dristi/7/teams/3', '/dashboard/dristi/7'],
  ['/dashboard/team/order/26-27', '/dashboard/team'],
])('the page above %s is %s', (path, above) => {
  expect(pageAbove(path)).toBe(above)
})
