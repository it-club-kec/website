import { createHash, randomUUID } from 'node:crypto'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'

const refusals = {
  'too busy': [429, 'rate_limit_exceeded'],
  'daily limit': [429, 'daily_quota_exceeded'],
  refuses: [422, 'validation_error', 'Bad address'],
  'does not know our key': [401, 'validation_error', 'API key is invalid'],
  'calls our key invalid with 400': [400, 'validation_error', 'API key is invalid'],
  'does not accept our domain': [403, 'validation_error', 'The domain is not verified'],
  'says the key is in use': [409, 'concurrent_idempotent_requests'],
} as const

type Behaviour =
  | keyof typeof refusals
  | 'ok'
  | 'takes it and never answers'
  | 'takes it and dies'
  | 'takes it and answers 500'
  | 'answers nonsense'

/** One email of a broadcast. The group is everybody who was in the segment at that moment. */
type Broadcast = { id: string; name: string; subject: string; html: string; text: string } & {
  segment: string
  status: string
}

type Request = { key: string; to: string; subject: string; html: string; text: string }

/** Stands in for Resend on this computer. Like the real one, it remembers each key and its content. */
export async function startFakeResend() {
  const known = new Map<string, { id: string; body: string }>()
  const state = {
    url: '',
    /** What it does with the next requests, one each. Then it is "ok" again. */
    next: [] as Behaviour[],
    requests: [] as Request[],
    /** What really reached a mailbox. */
    arrived: [] as Request[],
    /** Goes wrong once, at the first request that fits, like "POST /broadcasts/". */
    trouble: undefined as { at: string; does: Behaviour } | undefined,
    segments: new Map<string, { name: string; people: Set<string> }>(),
    contacts: new Map<string, { name: string; unsubscribed: boolean }>(),
    broadcasts: new Map<string, Broadcast>(),
    /** Each group email that reached a mailbox. */
    groupMail: [] as { to: string; subject: string; text: string }[],
    calls: [] as string[],
    stop: () => {
      server.closeAllConnections()
      server.close()
    },
  }

  /** The parts for groups. Resend has no keys against repeats here, so a second "send" would be sent. */
  function group(method: string, path: string, body: string): [number, object] {
    const [, kind = '', id = '', more = '', last = ''] = path
      .replace(/\?.*/, '')
      .split('/')
      .map(decodeURIComponent)
    const missing: [number, object] = [404, { name: 'not_found' }]
    const list = (rows: object[]): [number, object] => [200, { data: rows, has_more: false }]
    const segment = state.segments.get(id)
    if (kind === 'segments') {
      if (method === 'POST') {
        if (state.segments.size >= 3) return [422, { name: 'validation_error' }]
        const made = randomUUID()
        state.segments.set(made, { name: JSON.parse(body).name, people: new Set() })
        return [201, { id: made }]
      }
      if (more === 'contacts') {
        if (!segment) return missing
        return list(
          [...segment.people].map((email) => ({ id: email, email, ...state.contacts.get(email) })),
        )
      }
      if (method === 'DELETE') return state.segments.delete(id) ? [200, { id }] : missing
      return list([...state.segments].map(([key, { name }]) => ({ id: key, name })))
    }
    if (kind === 'contacts' && id === 'imports') {
      if (method === 'GET') return [200, { status: 'completed' }]
      const to = /"id":"([^"]+)"/.exec(body)?.[1] ?? ''
      for (const [, email = '', name = ''] of body.matchAll(/^"([^"]+@[^"]+)","([^"]*)"/gm)) {
        const before = state.contacts.get(email)
        state.contacts.set(email, { name, unsubscribed: before?.unsubscribed ?? false })
        state.segments.get(to)?.people.add(email)
      }
      return [202, { id: randomUUID() }]
    }
    if (kind === 'contacts') {
      if (more) return state.segments.get(last)?.people.delete(id) ? [200, { id }] : missing
      const contact = state.contacts.get(id)
      if (!contact) return missing
      if (method === 'DELETE') state.contacts.delete(id)
      return [200, { email: id, ...contact }]
    }
    if (method === 'POST' && !id) {
      const { segment_id, ...rest } = JSON.parse(body)
      const made = randomUUID()
      state.broadcasts.set(made, { ...rest, id: made, segment: segment_id, status: 'draft' })
      return [201, { id: made }]
    }
    if (!id) return list([...state.broadcasts.values()])
    const letter = state.broadcasts.get(id)
    if (!letter) return missing
    if (more === 'send') {
      letter.status = 'sent'
      for (const to of state.segments.get(letter.segment)?.people ?? []) {
        const { name, unsubscribed } = state.contacts.get(to)!
        const text = letter.text.replaceAll('{{{contact.first_name|there}}}', name || 'there')
        if (!unsubscribed) state.groupMail.push({ to, subject: letter.subject, text })
      }
    }
    if (method === 'DELETE') state.broadcasts.delete(id)
    return [200, letter]
  }

  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = []
    for await (const chunk of request) chunks.push(chunk)
    const text = Buffer.concat(chunks).toString()
    const { method = '', url = '' } = request
    if (url !== '/emails') {
      const call = `${method} ${url}`
      state.calls.push(call)
      const does = state.trouble && call.startsWith(state.trouble.at) ? state.trouble.does : 'ok'
      if (does !== 'ok') state.trouble = undefined
      const reply = (status: number, body: object) => {
        response.writeHead(status, { 'Content-Type': 'application/json' })
        response.end(JSON.stringify(body))
      }
      if (does in refusals) {
        const [status, name] = refusals[does as keyof typeof refusals]
        return reply(status, { name })
      }
      const [status, body] = group(method, url, text)
      if (does === 'takes it and dies') return request.socket.destroy()
      if (does === 'takes it and answers 500') return reply(500, { name: 'application_error' })
      return reply(status, body)
    }
    const key = String(request.headers['idempotency-key'])
    const { to, ...rest } = JSON.parse(text)
    const mail: Request = { key, to: to[0], ...rest }
    state.requests.push(mail)
    const answer = (status: number, body: object | string) => {
      response.writeHead(status, { 'Content-Type': 'application/json' })
      response.end(typeof body === 'string' ? body : JSON.stringify(body))
    }

    const behaviour = state.next.shift() ?? 'ok'
    if (behaviour in refusals) {
      const [status, name, words = ''] = refusals[behaviour as keyof typeof refusals]
      return answer(status, { name, message: `${words} ${mail.to}` })
    }

    const body = createHash('sha256').update(text).digest('hex')
    const before = known.get(key)
    if (before && before.body !== body) return answer(409, { name: 'invalid_idempotent_request' })
    const { id } = before ?? { id: randomUUID() }
    if (!before) {
      known.set(key, { id, body })
      state.arrived.push(mail)
    }
    if (behaviour === 'takes it and never answers') return
    if (behaviour === 'takes it and dies') return request.socket.destroy()
    if (behaviour === 'takes it and answers 500') return answer(500, { name: 'application_error' })
    if (behaviour === 'answers nonsense') return answer(200, 'not json')
    answer(200, { id })
  })
  await new Promise<void>((ready) => server.listen(0, '127.0.0.1', ready))
  state.url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/emails`
  return state
}
