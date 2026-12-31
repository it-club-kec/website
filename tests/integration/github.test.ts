import { createHmac, randomBytes } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { POST } from '@/app/api/webhooks/github/route'
import { env } from '@/lib/env'
import { makeRepository, makeTeamEvent, removeTeams } from '../support/dristi'
import { mine, removeMine } from '../support/registrations'
import { openManyConnections } from '../support/server'
import { sql, tag } from '../support/sql'

const secret = randomBytes(32).toString('hex')
const logged: unknown[][] = []
let event = 0

beforeAll(() => {
  openManyConnections()
  vi.spyOn(console, 'error').mockImplementation((...words) => void logged.push(words))
  event = makeTeamEvent('hackathon', { set: { starts_at: `now() - interval '1 hour'` } }).id
})
beforeEach(() => {
  logged.length = 0
  env.GITHUB_WEBHOOK_SECRET = secret
})
afterAll(() => {
  removeTeams()
  removeMine()
})

const commit = (message = 'Add the first page', more = {}) => ({
  id: randomBytes(20).toString('hex'),
  message,
  timestamp: '1999-01-01T00:00:00Z',
  author: { name: 'Made Up', email: 'made.up@example.com' },
  added: ['a.ts'],
  removed: [],
  modified: ['b.ts', 'c.ts'],
  ...more,
})
const push = (repository: { name: string; number: number }, commits: object[] = [commit()]) => ({
  ref: 'refs/heads/main',
  repository: { id: repository.number, full_name: repository.name, private: false },
  commits,
})

type Sent = { id?: string; event?: string; by?: string; signature?: string | null; text?: string }
function message(body: object, { id, event = 'push', by = secret, signature, text }: Sent = {}) {
  const raw = text ?? JSON.stringify(body)
  const good = `sha256=${createHmac('sha256', by).update(raw).digest('hex')}`
  const headers = new Headers({
    'X-GitHub-Event': event,
    'X-GitHub-Delivery': id ?? `${mine}-${tag()}`,
    'Content-Type': 'application/json',
  })
  if (signature !== null) headers.set('X-Hub-Signature-256', signature ?? good)
  return new Request('http://localhost/api/webhooks/github', { method: 'POST', headers, body: raw })
}
const send = async (...values: Parameters<typeof message>) =>
  (await POST(message(...values))).status
const commitsOf = (repository: { name: string }) =>
  Number(
    sql(`select count(*) from public.commits c join public.repositories r on r.id = c.repository_id
      where r.full_name = '${repository.name}'`),
  )

describe('a push message', () => {
  test('saves the commits once, in the order in which we heard of them', async () => {
    const repository = makeRepository(event)
    const body = push(repository, [commit('First\n\nLong words'), commit('Second')])
    expect(await send(body)).toBe(200)
    const rows = sql(`select string_agg(message || ' ' || files, ', ' order by c.id)
      || (max(received_at) > now() - interval '1 minute')
      from public.commits c join public.repositories r on r.id = c.repository_id
      where r.full_name = '${repository.name}'`)
    expect(rows).toBe('First 3, Second 3true')
    expect(
      sql(`select github_id from public.repositories where full_name = '${repository.name}'`),
    ).toBe(String(repository.number))
  })

  test('that comes 20 times at once changes something once', async () => {
    const repository = makeRepository(event)
    const body = push(repository)
    const id = `${mine}-${tag()}`
    const answers = await Promise.all(Array.from({ length: 20 }, () => send(body, { id })))
    expect(new Set(answers)).toEqual(new Set([200]))
    expect(commitsOf(repository)).toBe(1)
    expect(await send(push(repository, [commit()]), { id })).toBe(200)
    expect(commitsOf(repository)).toBe(1)
  })

  test('with commits we have already adds only the new one', async () => {
    const repository = makeRepository(event)
    const first = commit()
    await send(push(repository, [first]))
    await send(push(repository, [first, commit()]))
    expect(commitsOf(repository)).toBe(2)
  })

  test('still finds a repository that got a new name', async () => {
    const repository = makeRepository(event)
    await send(push(repository))
    await send(push({ ...repository, name: `${mine}/renamed-${tag()}` }))
    expect(commitsOf(repository)).toBe(2)
  })

  test('cannot take the place of a repository we know, by using its old name', async () => {
    const repository = makeRepository(event)
    await send(push(repository))
    expect(await send(push({ ...repository, number: repository.number + 1 }))).toBe(200)
    expect(commitsOf(repository)).toBe(1)
  })

  test('keeps the commits when an emoji stands at the cut or a message holds an empty byte', async () => {
    const repository = makeRepository(event)
    const long = `${'a'.repeat(499)}\u{1F680} and more`
    expect(await send(push(repository, [commit(long), commit('Odd\0 byte')]))).toBe(200)
    expect(commitsOf(repository)).toBe(2)
  })

  test('shows the first line with words, on one line and without hidden letters', async () => {
    const repository = makeRepository(event)
    const messages = ['\n\n---\nAdd\tthe  page\nMore', 'Turn\u202Eed around', '\u{1F680}', '\n']
    expect(
      await send(
        push(
          repository,
          messages.map((message) => commit(message)),
        ),
      ),
    ).toBe(200)
    const saved = sql(`select string_agg('[' || message || ']', '' order by c.id)
      from public.commits c join public.repositories r on r.id = c.repository_id
      where r.full_name = '${repository.name}'`)
    expect(saved).toBe('[Add the page][Turned around][\u{1F680}][]')
  })

  test('about a repository of nobody is thrown away', async () => {
    expect(await send(push({ name: `${mine}/nobody`, number: 1 }))).toBe(200)
  })

  test('keeps no email and none of the rest of the message', async () => {
    const id = `${mine}-${tag()}`
    await send(push(makeRepository(event)), { id })
    const saved = sql(`select payload from private.webhook_events where delivery_id = '${id}'`)
    expect(Object.keys(JSON.parse(saved))).toEqual(['repository'])
  })
})

describe('a forged message changes nothing', () => {
  test.each<[string, Sent]>([
    ['another secret', { by: 'x'.repeat(32) }],
    ['an empty secret', { by: '' }],
    ['no signature', { signature: null }],
    ['an empty signature', { signature: '' }],
    ['only the start of a signature', { signature: 'sha256=' }],
    ['a signature that is no hex', { signature: `sha256=${'z'.repeat(64)}` }],
    ['the old kind of signature', { signature: `sha1=${'a'.repeat(40)}` }],
    ['a delivery ID with odd signs', { id: "x' or 1=1" }],
  ])('%s', async (_, sent) => {
    const repository = makeRepository(event)
    expect(await send(push(repository), sent)).toBe(401)
    expect(commitsOf(repository)).toBe(0)
  })

  test('a body that was changed after it was signed', async () => {
    const repository = makeRepository(event)
    const signature = message(push(repository)).headers.get('X-Hub-Signature-256')
    expect(await send(push(repository, [commit(), commit()]), { signature })).toBe(401)
    expect(commitsOf(repository)).toBe(0)
  })
})

describe('other messages', () => {
  test('without a secret there is no such address', async () => {
    env.GITHUB_WEBHOOK_SECRET = undefined
    expect(await send(push(makeRepository(event)))).toBe(404)
  })

  test('a ping and a push without commits are fine', async () => {
    expect(await send({ zen: 'Hello' }, { event: 'ping' })).toBe(200)
    expect(await send(push(makeRepository(event), []))).toBe(200)
  })

  test('one that is too large is refused before it is read', async () => {
    const request = message(push(makeRepository(event)))
    request.headers.set('Content-Length', String(5 * 1024 * 1024))
    expect((await POST(request)).status).toBe(413)
    expect(request.bodyUsed).toBe(false)
    expect(await send({}, { text: 'x'.repeat(4 * 1024 * 1024 + 1) })).toBe(413)
  })

  test('one we cannot read is refused, and the log says nothing of what was in it', async () => {
    expect(await send({}, { text: '{"commits": "Made Up' })).toBe(400)
    expect(await send({ repository: { id: 1, full_name: 'Made Up' }, commits: 'Made Up' })).toBe(
      400,
    )
    expect(logged).toHaveLength(2)
    expect(JSON.stringify(logged)).not.toContain('Made Up')
  })
})
