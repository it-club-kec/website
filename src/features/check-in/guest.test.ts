import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { ticketCode } from '@/lib/links'
import {
  atTheDoor,
  hasSameName,
  isTicketCode,
  keyOf,
  named,
  sameNames,
  withScans,
  type Guest,
  type Scan,
} from './guest'

const guest = (name: string, at: string | null = null): Guest => ({
  key: name,
  name,
  at,
  scan: at && `scan of ${name}`,
})
const scan = (key: string, id: string, undo = false): Scan => ({
  id,
  key,
  at: '2027-02-14T04:00:00Z',
  undo,
})
const here = (guests: Guest[]) => guests.filter(({ at }) => at).map(({ name }) => name)

describe('the list with what waits on the phone', () => {
  const guests = [guest('Asha'), guest('Bina', '2027-02-14T03:00:00Z')]

  it('counts a scan before the server has it, and a second scan changes nothing', () => {
    const now = withScans(guests, [scan('Asha', '1'), scan('Asha', '2'), scan('Bina', '3')])
    expect(here(now)).toEqual(['Asha', 'Bina'])
    expect(now.map((one) => one.scan)).toEqual(['1', 'scan of Bina'])
  })

  it('takes back one scan, and never the scan of another phone', () => {
    expect(here(withScans(guests, [scan('Asha', '1'), scan('Asha', '1', true)]))).toEqual(['Bina'])
    expect(here(withScans(guests, [scan('Bina', '3', true)]))).toEqual(['Bina'])
    expect(here(withScans(guests, [scan('Bina', 'scan of Bina', true)]))).toEqual([])
  })

  it('leaves out people who are not on the list any more', () => {
    expect(withScans(guests, [scan('Gone', '1')])).toEqual(guests)
  })
})

describe('finding a name', () => {
  const guests = [guest('Élodie Rai'), guest('सीता राई'), guest('Asha Rai', '2027-02-14T03:00:00Z')]

  it('needs no accents or order, and works in Nepali', () => {
    const names = (search: string) => named(guests, search).map(({ name }) => name)
    expect(names('rai elo')).toEqual(['Élodie Rai'])
    expect(names(' सीता')).toEqual(['सीता राई'])
    expect(names('')).toHaveLength(3)
    expect(names('Bina')).toEqual([])
  })

  it('shows who still has to come first', () => {
    expect(atTheDoor(guests).at(-1)?.name).toBe('Asha Rai')
  })

  it('marks two people with one name', () => {
    const twice = sameNames([...guests, guest('ASHA RAI')])
    expect(guests.filter((one) => hasSameName(twice, one)).map(({ name }) => name)).toEqual([
      'Asha Rai',
    ])
  })
})

it('knows our codes, and makes the same hash as the server', async () => {
  const code = ticketCode({ id: '0b8f6f8e-6f0e-4b0e-9d5c-0f7a1b2c3d4e', version: 1 })
  expect(isTicketCode(code)).toBe(true)
  expect(isTicketCode('https://example.com')).toBe(false)
  expect(await keyOf(code)).toBe(createHash('sha256').update(code).digest('base64url'))
})
