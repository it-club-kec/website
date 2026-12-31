import 'server-only'
import { env } from './env'

/** Without a key, on a local computer, everyone passes. env.ts refuses to start the live site that way. */
export async function isHuman(token: string | undefined, address: string) {
  if (!env.TURNSTILE_SECRET_KEY) return true
  if (!token || token.length > 2048) return false
  try {
    const response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
        remoteip: address,
      }),
      signal: AbortSignal.timeout(5_000),
    })
    const answer: unknown = await response.json()
    return (
      typeof answer === 'object' &&
      answer !== null &&
      'success' in answer &&
      answer.success === true
    )
  } catch {
    return false
  }
}
