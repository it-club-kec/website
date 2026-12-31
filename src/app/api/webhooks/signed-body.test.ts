import { createHmac, randomBytes } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { signedBody } from './signed-body'

const key = randomBytes(32)
const secret = `v1,whsec_${key.toString('base64')}`
const now = () => Math.floor(Date.now() / 1000)

function signed({ id = 'msg_1', time = String(now()), body = '{"a":1}', by = key } = {}) {
  const signature = createHmac('sha256', by).update(`${id}.${time}.${body}`).digest('base64')
  return { id, time, body, signature: `v1,${signature}` }
}

const send = ({ id, time, body, signature }: ReturnType<typeof signed>, name = 'webhook') =>
  new Request('http://localhost/api', {
    method: 'POST',
    headers: {
      [`${name}-id`]: id,
      [`${name}-timestamp`]: time,
      [`${name}-signature`]: signature,
    },
    body,
  })

describe('a signed message', () => {
  it('opens when the sender knows the secret', async () => {
    expect(await signedBody(send(signed()), 'webhook', secret)).toEqual({
      id: 'msg_1',
      body: '{"a":1}',
    })
    const short = secret.replace('v1,', '')
    expect(await signedBody(send(signed(), 'svix'), 'svix', short)).not.toBeNull()
  })

  it('accepts one good signature between others, with spaces or commas', async () => {
    const good = signed()
    const wrong = `v1,${randomBytes(32).toString('base64')}`
    for (const signature of [`${wrong} ${good.signature}`, `${wrong}, ${good.signature}`]) {
      expect(await signedBody(send({ ...good, signature }), 'webhook', secret)).not.toBeNull()
    }
  })

  it.each([
    ['another secret', signed({ by: randomBytes(32) })],
    ['a changed body', { ...signed(), body: '{"a":2}' }],
    ['a changed ID', { ...signed(), id: 'msg_2' }],
    [
      'a newer time than was signed',
      { ...signed({ time: String(now() - 900) }), time: `${now()}` },
    ],
    ['an old time', signed({ time: String(now() - 301) })],
    ['a time in the future', signed({ time: String(now() + 330) })],
    ['a time that is no number', signed({ time: 'NaN' })],
    ['no signature', { ...signed(), signature: '' }],
    ['an empty signature', { ...signed(), signature: 'v1,' }],
    ['another version', { ...signed(), signature: signed().signature.replace('v1,', 'v1a,') }],
    ['an ID with odd signs', signed({ id: "x';--" })],
    ['no ID', signed({ id: '' })],
  ])('stays closed with %s', async (_, message) => {
    expect(await signedBody(send(message), 'webhook', secret)).toBeNull()
  })

  it('stays closed for a body that is too large, also when its size is not announced', async () => {
    const [fits, tooLarge] = ['x'.repeat(256 * 1024), 'x'.repeat(256 * 1024 + 1)]
    expect(await signedBody(send(signed({ body: fits })), 'webhook', secret)).not.toBeNull()
    expect(await signedBody(send(signed({ body: tooLarge })), 'webhook', secret)).toBeNull()
    const announced = send(signed({ body: tooLarge }))
    announced.headers.set('content-length', String(tooLarge.length))
    expect(await signedBody(announced, 'webhook', secret)).toBeNull()
    expect(announced.bodyUsed).toBe(false)
  })

  it('never opens when our own secret is broken, because anyone could sign with nothing', async () => {
    const byNobody = signed({ by: Buffer.alloc(0) })
    expect(await signedBody(send(byNobody), 'webhook', 'v1,whsec_')).toBeNull()
  })
})
