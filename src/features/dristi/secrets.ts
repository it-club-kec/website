import 'server-only'
import { keyedHash } from '@/lib/hash'
import { codeLetters, plainCode, showCode } from './team-code'

/**
 * A new team code with 60 bits. Nobody can work it out without the secret key of the site, and the
 * same words give the same code. So a form that is sent again after a lost answer gets its code back,
 * although we save only the hash.
 */
export function newTeamCode(...words: string[]) {
  const bytes = Buffer.from(keyedHash('new-team-code', JSON.stringify(words)), 'base64url')
  return showCode([...bytes.subarray(0, 12)].map((byte) => codeLetters[byte & 31]).join(''))
}

/** What we save, and what the cookie holds. Without the key nobody can turn a guess into it. */
export const codeHash = (code: string) => keyedHash('team-code', plainCode(code))

/** One flag in two challenges gives two hashes. Spaces around it do not count, capital letters do. */
export const flagHash = (challenge: number, flag: string) =>
  keyedHash(`flag:${challenge}`, flag.trim())

/** How Postgres takes the bytes of a hash. */
export const asBytes = (hash: string) => `\\x${Buffer.from(hash, 'base64url').toString('hex')}`
