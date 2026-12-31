import { expect, test } from 'vitest'
import { newAddress } from './new-address'

const rows = [
  { from: '/members', to: '/team' },
  { from: '/old', to: '/older' },
  { from: '/older', to: '/team?year=1#top' },
  { from: '/here', to: '/there' },
  { from: '/there', to: '/here' },
  { from: '/me', to: '/me?again=1' },
  { from: '/up', to: '/up/down' },
  { from: '/out', to: '//evil.test' },
  { from: '/tab', to: '/\t/evil.test' },
  { from: '/web', to: 'https://evil.test' },
  { from: '/script', to: 'javascript:alert(1)' },
]

test.each([
  ['a row of the table', '/members', '/team'],
  ['two moves are one step', '/old', '/team?year=1#top'],
  ['the notices of the old site', '/notices', '/events'],
  ['one notice of the old site', '/notices/3', '/events'],
  ['an address that never moved', '/nothing', null],
  ['a circle', '/here', null],
  ['a move to itself', '/me', null],
  ['a move to right below itself', '/up/down', null],
  ['another website', '/out', null],
  ['another website behind a tab, which browsers drop', '/tab', null],
  ['a full address', '/web', null],
  ['a script', '/script', null],
])('%s', (_, from, to) => expect(newAddress(rows, from)).toBe(to))

test('the table can send an old notice somewhere else', () => {
  expect(newAddress([{ from: '/notices/3', to: '/blog/x' }], '/notices/3')).toBe('/blog/x')
})
