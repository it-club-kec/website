import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { env } from './env'

export function keyedHash(purpose: string, value: string) {
  return createHmac('sha256', env.HASH_PEPPER).update(`${purpose}\n${value}`).digest('base64url')
}

export function sameSecret(given: string, expected: string) {
  const digest = (value: string) => createHmac('sha256', env.HASH_PEPPER).update(value).digest()
  return timingSafeEqual(digest(given), digest(expected))
}
