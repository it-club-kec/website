import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'

const fiveMinutes = 5 * 60
const largest = 256 * 1024

/**
 * Standard Webhooks, used by Supabase with "webhook-" headers and by Resend with "svix-" headers.
 * Gives the ID and the body only when the sender knows the secret and signed it just now.
 */
export async function signedBody(request: Request, sender: 'webhook' | 'svix', secret: string) {
  const header = (name: string) => request.headers.get(`${sender}-${name}`) ?? ''
  const id = header('id')
  const time = header('timestamp')
  if (!/^[\w.-]{1,150}$/.test(id) || !/^\d{1,12}$/.test(time)) return null
  if (Math.abs(Date.now() / 1000 - Number(time)) > fiveMinutes) return null
  if (Number(request.headers.get('content-length')) > largest) return null

  const key = Buffer.from(secret.replace(/^(v1,)?whsec_/, ''), 'base64')
  if (key.length < 16) return null
  const body = Buffer.from(await request.arrayBuffer())
  if (body.length > largest) return null
  const expected = createHmac('sha256', key).update(`${id}.${time}.`).update(body).digest()
  const isSigned = [...header('signature').matchAll(/v1,([A-Za-z0-9+/=]+)/g)].some(
    ([, text = '']) => {
      const given = Buffer.from(text, 'base64')
      return given.length === expected.length && timingSafeEqual(given, expected)
    },
  )
  return isSigned ? { id, body: body.toString('utf8') } : null
}
