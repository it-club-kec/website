import { describe, expect, it } from 'vitest'
import { linkValues } from './link-values'
import { accountLink, cancelSeatLink, isLinkCode, leaveJoiningListLink, linkCode } from './links'

const id = '0b8f6f8e-6f0e-4b0e-9d5c-0f7a1b2c3d4e'
const other = '1b8f6f8e-6f0e-4b0e-9d5c-0f7a1b2c3d4e'

describe('private links', () => {
  it('makes the same long code again, without saving it', () => {
    const code = linkCode('cancel-seat', { id, version: 1 })
    expect(code).toBe(linkCode('cancel-seat', { id, version: 1 }))
    expect(Buffer.from(code, 'base64url').length * 8).toBeGreaterThanOrEqual(128)
  })

  it('refuses the code of another person, version or purpose, and any small change', () => {
    const code = linkCode('cancel-seat', { id, version: 1 })
    const works = (given: string, link = { id, version: 1 }) =>
      isLinkCode('cancel-seat', link, given)
    expect(works(code)).toBe(true)
    expect(works(code, { id: other, version: 1 })).toBe(false)
    expect(works(code, { id, version: 2 })).toBe(false)
    expect(isLinkCode('leave-joining-list', { id, version: 1 }, code)).toBe(false)
    for (const wrong of ['', code.slice(1), `${code}A`, code.toLowerCase(), 'é'.repeat(43)]) {
      expect(works(wrong)).toBe(false)
    }
  })

  it('keeps every private value after the #, where no server sees it', () => {
    for (const link of [
      cancelSeatLink({ id, version: 3 }),
      leaveJoiningListLink(id),
      accountLink('recovery', 'secret-token'),
    ]) {
      const { origin, search, hash } = new URL(link)
      expect(origin).toBe('http://localhost:3100')
      expect(search).toBe('')
      expect(hash.length).toBeGreaterThan(10)
    }
  })

  it('gives the page the values that the server made', () => {
    const { hash } = new URL(cancelSeatLink({ id, version: 3 }))
    const code = linkCode('cancel-seat', { id, version: 3 })
    expect(linkValues(hash)).toEqual({ id, version: 3, code })
    expect(linkValues('')).toEqual({ id: '', version: 0, code: '' })
  })
})
