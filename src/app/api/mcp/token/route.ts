import { createHash } from 'node:crypto'
import { clientById } from '@/lib/ai/clients'
import { ifAiIsOn, reply } from '@/lib/ai/door'
import { accessSeconds, aiAddress, aiScope, isAiAddress, isOurKey, newAiKeys } from '@/lib/db/ai'
import { DatabaseError } from '@/lib/db/must'
import { visitorAddress, withinLimits } from '@/lib/limits'

const largest = 8 * 1024

/** An AI tool changes the code from the connect page for keys here, and later an old key for new ones. */
export const POST = (request: Request) =>
  ifAiIsOn('ai.token', async () => {
    if (Number(request.headers.get('content-length')) > largest) return refuse('invalid_request')
    const body = await request.text()
    if (body.length > largest) return refuse('invalid_request')
    const sent = new URLSearchParams(body)

    const type = sent.get('grant_type')
    const isCode = type === 'authorization_code'
    if (!isCode && type !== 'refresh_token') return refuse('unsupported_grant_type')
    const client = clientById(sent.get('client_id'))
    if (!client) return refuse('invalid_client')
    if (!isAiAddress(sent.get('resource') ?? aiAddress)) return refuse('invalid_target')
    const key = sent.get(isCode ? 'code' : 'refresh_token')
    if (!key) return refuse('invalid_request')
    if (!isOurKey(key)) return refuse('invalid_grant')
    // Claude and ChatGPT ask for everybody from a few addresses. The database limits each connection.
    const limit = { key: `ai.token:${await visitorAddress()}`, max: 600, seconds: 60 }
    if (!(await withinLimits([limit]))) return slowDown()

    const proof = isCode && {
      redirect: sent.get('redirect_uri') ?? undefined,
      challenge: createHash('sha256')
        .update(sent.get('code_verifier') ?? '')
        .digest('base64url'),
    }
    const keys = await newAiKeys(key, client.key, proof || undefined).catch((error: unknown) => {
      if (error instanceof DatabaseError && error.message === 'too_many') return 'too_many' as const
      throw error
    })
    if (keys === 'too_many') return slowDown()
    if (!keys) return refuse('invalid_grant')
    return reply({
      access_token: keys.access,
      token_type: 'Bearer',
      expires_in: accessSeconds,
      refresh_token: keys.refresh,
      scope: aiScope,
    })
  })

const slowDown = () => reply({ error: 'slow_down' }, 429, { 'Retry-After': '600' })
const refuse = (error: string) => reply({ error }, error === 'invalid_client' ? 401 : 400)
