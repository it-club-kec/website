import { createHash, randomBytes } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { GET as resource } from '@/app/.well-known/oauth-protected-resource/[[...path]]/route'
import { GET as login } from '@/app/.well-known/oauth-authorization-server/route'
import { POST as mcp } from '@/app/api/mcp/route'
import { POST as register } from '@/app/api/mcp/register/route'
import { POST as token } from '@/app/api/mcp/token/route'
import { connectTool, disconnectTool } from '@/features/ai/actions'
import { readAsked } from '@/features/ai/asked'
import { changePassword } from '@/features/account/settings-actions'
import { setAiFor } from '@/features/site/setting-actions'
import type { Right } from '@/lib/auth/rights'
import { aiAddress, connectAi } from '@/lib/db/ai'
import { sessionDb } from '@/lib/db/session'
import { appCode, logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { browser, newAddress } from '../support/request'
import { borrowSettings } from '../support/settings'

let putBack = () => {}
beforeAll(async () => {
  putBack = await borrowSettings()
})
beforeEach(() => {
  browser.address = newAddress()
  sql(`update public.site_settings set ai_for = 'everybody'`)
})
afterAll(() => {
  putBack()
  removePeople()
})

const { origin } = new URL(aiAddress)
const redirect = 'https://claude.ai/api/mcp/auth_callback'
const client = 'https://claude.ai/oauth/mcp-oauth-client-metadata'
const other = 'https://chatgpt.com/oauth/client.json'

const query = (challenge: string) => ({
  response_type: 'code',
  client_id: client,
  redirect_uri: redirect,
  code_challenge: challenge,
  code_challenge_method: 'S256',
  resource: aiAddress,
  state: 'from the tool',
})
type Person = Awaited<ReturnType<typeof makePerson>>
async function connect(person: Person, rights: Right[], from = {}) {
  const verifier = randomBytes(32).toString('base64url')
  const wanted = {
    ...query(createHash('sha256').update(verifier).digest('base64url')),
    ...from,
  }
  const asked = readAsked(wanted)!
  const answer = await connectTool({ asked, rights, password: person.password })
  if (!answer.ok) return { answer, code: '', verifier }
  const back = new URL(answer.data.address)
  expect(back.href.split('?')[0]).toBe(wanted.redirect_uri)
  expect(back.searchParams.get('state')).toBe('from the tool')
  expect(back.searchParams.get('iss')).toBe(origin)
  return { answer, code: back.searchParams.get('code')!, verifier }
}

type Keys = { status: number; error?: string; access_token?: string; refresh_token?: string }
async function askToken(values: Record<string, string>): Promise<Keys> {
  const body = new URLSearchParams({ client_id: client, resource: aiAddress, ...values })
  const answer = await token(new Request(`${aiAddress}/token`, { method: 'POST', body }))
  expect(answer.headers.get('cache-control')).toContain('no-store')
  return { status: answer.status, ...((await answer.json()) as object) }
}
const change = (code: string, verifier: string, more = {}) =>
  askToken({
    grant_type: 'authorization_code',
    code,
    code_verifier: verifier,
    redirect_uri: redirect,
    ...more,
  })
const renew = (key: string, more = {}) =>
  askToken({ grant_type: 'refresh_token', refresh_token: key, ...more })

function call(key: string | null, method: string, params = {}, headers = {}) {
  return mcp(
    new Request(aiAddress, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        ...(key && { authorization: `Bearer ${key}` }),
        ...headers,
      },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    }),
  )
}
async function runTool(key: string, name = 'my_access', values = {}) {
  const answer = await call(key, 'tools/call', { name, arguments: values })
  if (!answer.ok) return answer.status
  const text = await answer.text()
  const json = text.startsWith('{') ? text : text.split('data: ')[1]!
  return JSON.parse(json) as { result?: { content: { text: string }[]; isError?: boolean } }
}
const words = (answer: Awaited<ReturnType<typeof runTool>>) =>
  typeof answer === 'number' ? answer : answer.result?.content[0]?.text

test('connects with the second step and the password, and gives only what was ticked', async () => {
  const person = await makePerson('lead_writer')
  await logIn(person)
  expect((await connect(person, ['write'])).answer).toMatchObject({ problem: 'second_step' })
  await logInWithApp(person)
  expect((await connect({ ...person, password: 'wrong' }, ['write'])).answer).toMatchObject({
    fields: { password: expect.any(String) },
  })
  expect((await connect(person, ['events'])).answer).toMatchObject({ problem: 'refused' })

  const { code, verifier } = await connect(person, ['write'])
  expect(await change(code, 'x'.repeat(43))).toMatchObject({ status: 400, error: 'invalid_grant' })
  expect(await change(code, verifier, { client_id: other })).toMatchObject({ status: 400 })
  expect(await change(code, verifier, { resource: 'https://evil.example/api/mcp' })).toMatchObject({
    error: 'invalid_target',
  })
  const keys = await change(code, verifier)
  expect(keys).toMatchObject({ status: 200, token_type: 'Bearer', expires_in: 900 })
  expect(words(await runTool(keys.access_token!))).toBe('{"role":"Lead writer","rights":["write"]}')

  const next = await renew(keys.refresh_token!)
  expect(await runTool(keys.access_token!)).toBe(401)
  expect(words(await runTool(next.access_token!))).toContain('write')
  const saved = sql(`select string_agg(c::text, '') || (select string_agg(k::text, '')
    from private.ai_keys k) from private.ai_connections c`)
  for (const key of [code, keys.access_token!, next.refresh_token!])
    expect(saved).not.toContain(key)
})

test('the key opens nothing at the database address and at the login server', async () => {
  const person = await makePerson('super_admin')
  await logInWithApp(person)
  const { code, verifier } = await connect(person, ['write', 'events'])
  const keys = await change(code, verifier)
  const base = process.env.SUPABASE_URL!
  const ask = (path: string, key: string, body?: object) =>
    fetch(`${base}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        apikey: process.env.SUPABASE_PUBLISHABLE_KEY!,
        authorization: `Bearer ${key}`,
        'content-type': 'application/json',
      },
      body: body && JSON.stringify(body),
    }).then(({ status }) => status)
  for (const key of [keys.access_token!, keys.refresh_token!]) {
    for (const path of ['events', 'posts', 'staff_accounts', 'registrations']) {
      expect(await ask(`/rest/v1/${path}`, key)).toBe(401)
    }
    expect(await ask('/rest/v1/rpc/staff_list', key, {})).toBe(401)
    expect(await ask('/rest/v1/rpc/ai_connections', key, {})).toBe(401)
    expect(await ask('/auth/v1/user', key)).toBe(403)
    expect(await ask('/auth/v1/factors', key, { factor_type: 'totp' })).toBe(403)
    const refresh = '/auth/v1/token?grant_type=refresh_token'
    expect(await ask(refresh, key, { refresh_token: key })).toBe(400)
  }
  // And the login of a person is no key for the tools.
  const own = (await (await sessionDb()).auth.getSession()).data.session!.access_token
  expect(await runTool(own)).toBe(401)
})

test('ends with a disconnect, a new password and the switch', async () => {
  const person = await makePerson('admin')
  const secret = await logInWithApp(person)
  const fresh = async () => {
    const { code, verifier } = await connect(person, ['events'])
    return change(code, verifier)
  }
  let keys = await fresh()
  const list = async () => (await (await sessionDb()).rpc('ai_connections', {})).data!
  const [mine] = await list()
  expect(mine).toMatchObject({ client: 'claude', rights: ['events'] })
  expect(await disconnectTool({ id: mine!.id })).toMatchObject({ ok: true })
  expect(await runTool(keys.access_token!)).toBe(401)
  expect(await renew(keys.refresh_token!)).toMatchObject({ error: 'invalid_grant' })

  keys = await fresh()
  expect(await setAiFor({ who: 'nobody' })).toMatchObject({ problem: 'not_allowed' })
  const past = await (
    await sessionDb()
  )
    .from('site_settings')
    .update({ ai_for: 'nobody' })
    .eq('id', 1)
  expect(past.error?.code).toBe('42501')
  const own = new Map(browser.cookies)
  await logInWithApp(await makePerson('super_admin'))
  const boss = new Map(browser.cookies)
  const choose = async (who: 'nobody' | 'super_admins' | 'everybody') => {
    browser.cookies = new Map(boss)
    expect(await setAiFor({ who })).toMatchObject({ ok: true })
    browser.cookies = new Map(own)
  }
  await choose('nobody')
  expect(await runTool(keys.access_token!)).toBe(404)
  const about = { params: Promise.resolve({ path: ['api', 'mcp'] }) }
  expect((await resource(new Request(origin), about)).status).toBe(404)
  expect((await login()).status).toBe(404)
  await choose('super_admins')
  expect(await runTool(keys.access_token!)).toBe(401)
  expect((await connect(person, ['events'])).answer).toMatchObject({ problem: 'refused' })
  await choose('everybody')
  expect(await runTool(keys.access_token!)).toBe(401)
  keys = await fresh()
  expect(words(await runTool(keys.access_token!))).toContain('Admin')

  const password = randomBytes(12).toString('hex')
  const changed = { current: person.password, password, again: password, code: appCode(secret) }
  expect(await changePassword(changed)).toMatchObject({ ok: true })
  expect(await runTool(keys.access_token!)).toBe(401)
})

test('tells a tool where to log in, and refuses strange pages, tools and big requests', async () => {
  const none = await call(null, 'tools/list')
  expect(none.status).toBe(401)
  const where = `${origin}/.well-known/oauth-protected-resource/api/mcp`
  expect(none.headers.get('www-authenticate')).toBe(
    `Bearer resource_metadata="${where}", scope="dashboard"`,
  )
  const about = (path?: string[]) =>
    resource(new Request(origin), { params: Promise.resolve({ path }) })
  for (const path of [undefined, ['api', 'mcp']]) {
    expect(await (await about(path)).json()).toMatchObject({
      resource: aiAddress,
      authorization_servers: [origin],
    })
  }
  expect((await about(['other'])).status).toBe(404)
  expect(await (await login()).json()).toMatchObject({
    issuer: origin,
    code_challenge_methods_supported: ['S256'],
    client_id_metadata_document_supported: true,
    registration_endpoint: `${aiAddress}/register`,
    authorization_response_iss_parameter_supported: true,
  })

  const good = query('a'.repeat(43))
  expect(readAsked(good)).not.toBeNull()
  expect(
    readAsked({ ...good, resource: aiAddress.toUpperCase().replace('/API/MCP', '/api/mcp') }),
  ).not.toBeNull()
  for (const wrong of [
    { client_id: 'https://evil.example/client' },
    { redirect_uri: 'https://evil.example/' },
    { resource: 'https://evil.example/api/mcp' },
    { resource: undefined },
    { code_challenge_method: 'plain' },
    { code_challenge: '' },
    { response_type: 'token' },
    { resource: `${aiAddress}/` },
  ]) {
    expect(readAsked({ ...good, ...wrong })).toBeNull()
  }

  const person = await makePerson('writer')
  await logInWithApp(person)
  const { code, verifier } = await connect(person, [])
  const { access_token: key } = await change(code, verifier)
  expect((await call(key!, 'tools/list', {}, { origin: 'https://evil.example' })).status).toBe(403)
  expect((await call(key!, 'tools/list', { big: 'x'.repeat(300_000) })).status).toBe(413)
  expect(words(await runTool(key!, 'staff.set_account'))).toBeUndefined()
  expect(JSON.stringify(await runTool(key!, 'my_access', { more: 1 }))).toMatch(
    /isError":true|"error"/,
  )
  for (let i = 0; i < 40; i++) await runTool(key!)
  expect(words(await runTool(key!))).toContain('Too many calls')
})

test('a used code counts only with its secret, and the way back may be left out', async () => {
  const person = await makePerson('writer')
  await logInWithApp(person)
  const { code, verifier } = await connect(person, ['write'])
  const evil = { redirect_uri: 'https://evil.example/' }
  expect(await change(code, verifier, evil)).toMatchObject({ error: 'invalid_grant' })
  const body = { grant_type: 'authorization_code', code, code_verifier: verifier }
  const keys = await askToken({ ...body, resource: aiAddress.replace('http', 'HTTP') })
  expect(keys).toMatchObject({ status: 200, scope: 'dashboard' })
  expect(await change(code, 'x'.repeat(43))).toMatchObject({ error: 'invalid_grant' })
  expect(words(await runTool(keys.access_token!))).toContain('write')
  expect(await change(code, verifier)).toMatchObject({ error: 'invalid_grant' })
  expect(await runTool(keys.access_token!)).toBe(401)
})

test('stops a tool that renews all the time', async () => {
  const person = await makePerson('writer')
  await logInWithApp(person)
  const { code, verifier } = await connect(person, [])
  let keys = await change(code, verifier)
  let times = 0
  for (; keys.status === 200 && times < 40; times++) keys = await renew(keys.refresh_token!)
  expect(keys).toMatchObject({ status: 429, error: 'slow_down' })
  // The hour can turn in the middle.
  expect(times).toBeLessThan(40)
})

test('a made-up key never reaches the database', async () => {
  const asked = vi.spyOn(globalThis, 'fetch')
  const made = `kec_${'a'.repeat(51)}`
  expect((await call(made, 'tools/list')).status).toBe(401)
  expect(await renew(made)).toMatchObject({ error: 'invalid_grant' })
  const paths = asked.mock.calls.map(([to]) => new URL(to as string).pathname)
  asked.mockRestore()
  // Only the switch, which is kept in the cache outside of tests.
  expect(new Set(paths)).toEqual(new Set(['/rest/v1/site_settings']))
})

test('takes one message at a time', async () => {
  const person = await makePerson('writer')
  await logInWithApp(person)
  const { code, verifier } = await connect(person, [])
  const { access_token: key } = await change(code, verifier)
  const send = (body: string) =>
    mcp(
      new Request(aiAddress, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
          authorization: `Bearer ${key}`,
        },
        body,
      }),
    )
  const one = { jsonrpc: '2.0', method: 'tools/call', params: { name: 'my_access', arguments: {} } }
  const many = JSON.stringify(Array.from({ length: 100 }, (_, id) => ({ ...one, id })))
  for (const body of [many, '[]', 'no json', '']) expect((await send(body)).status).toBe(400)
  expect((await send(JSON.stringify({ ...one, id: 1 }))).status).toBe(200)
})

test('nothing is saved when the answer cannot go back or the login ended', async () => {
  const person = await makePerson('writer')
  await logInWithApp(person)
  const { asked } = { asked: readAsked(query('a'.repeat(43)))! }
  const code = 'https://claude.ai/oauth/claude-code-client-metadata'
  const redirect = 'http://localhost:99999/callback'
  const way = { ...asked, client: code, redirect }
  expect(await connectTool({ asked: way, rights: [], password: person.password })).toMatchObject({
    problem: 'invalid',
  })
  const count = () =>
    sql(`select count(*) from private.ai_connections where user_id = '${person.id}'`)
  expect(count()).toBe('0')
  const session = sql(`select id from auth.sessions where user_id = '${person.id}'`)
  const values = { client: 'claude' as const, rights: [], redirect: '', challenge: '' }
  sql(`delete from auth.sessions where user_id = '${person.id}'`)
  await expect(connectAi(person.id, session, values)).rejects.toThrow('not_allowed')
  expect(count()).toBe('0')
})

const registerTool = (body: object | string) =>
  register(new Request(`${aiAddress}/register`, { method: 'POST', body: JSON.stringify(body) }))

test.each([
  ['Codex', 'https://chatgpt.com/oauth/codex/client.json', 'http://127.0.0.1:50123/callback'],
  [
    'Antigravity',
    'https://antigravity.google/oauth/client-metadata.json',
    'https://antigravity.google/oauth-callback',
  ],
  ['VS Code', 'https://vscode.dev/oauth/client-metadata.json', 'http://127.0.0.1:33418/'],
  ['Cursor', null, 'cursor://anysphere.cursor-mcp/oauth/callback'],
  ['Gemini CLI MCP Client', null, 'http://localhost:7777/oauth/callback'],
  ['Something new', null, 'http://127.0.0.1:4321/auth/done'],
])(
  '%s connects, and its code needs its own ID, address and secret',
  async (client_name, id, redirect_uri) => {
    let client_id = id
    if (!client_id) {
      const answer = await registerTool({ client_name, redirect_uris: [redirect_uri], scope: '' })
      expect(answer.status).toBe(201)
      client_id = ((await answer.json()) as { client_id: string }).client_id
    }
    const person = await makePerson('writer')
    await logInWithApp(person)
    const { code, verifier } = await connect(person, ['write'], { client_id, redirect_uri })
    const own = { client_id, redirect_uri }
    expect(await change(code, verifier, { ...own, client_id: client })).toMatchObject({
      status: 400,
    })
    expect(await change(code, 'x'.repeat(43), own)).toMatchObject({ error: 'invalid_grant' })
    const elsewhere = { ...own, redirect_uri: 'http://127.0.0.1:9/callback' }
    expect(await change(code, verifier, elsewhere)).toMatchObject({ error: 'invalid_grant' })
    const keys = await change(code, verifier, own)
    expect(keys.status).toBe(200)
    expect(words(await runTool(keys.access_token!))).toBe('{"role":"Writer","rights":["write"]}')
    expect(await renew(keys.refresh_token!, { client_id })).toMatchObject({ status: 200 })
  },
)

test('registering needs the switch, a small request and an address on the computer', async () => {
  expect((await registerTool({ redirect_uris: ['https://evil.example/'] })).status).toBe(400)
  expect(
    (await registerTool({ redirect_uris: ['http://localhost:1/a'], x: 'x'.repeat(9_000) })).status,
  ).toBe(400)
  sql(`update public.site_settings set ai_for = 'nobody'`)
  expect((await registerTool({ redirect_uris: ['http://localhost:1/a'] })).status).toBe(404)
})

test.each(['2025-03-26', '2025-06-18', '2025-11-25'])(
  'a tool that speaks the older MCP %s can start and list the tools',
  async (protocolVersion) => {
    const person = await makePerson('writer')
    await logInWithApp(person)
    const { code, verifier } = await connect(person, ['write'])
    const { access_token: key } = await change(code, verifier)
    const clientInfo = { name: 'test', version: '1' }
    const hello = await call(key!, 'initialize', { protocolVersion, capabilities: {}, clientInfo })
    expect(hello.status).toBe(200)
    expect(await hello.text()).toContain(`"protocolVersion":"${protocolVersion}"`)
    const list = await call(key!, 'tools/list', {}, { 'mcp-protocol-version': protocolVersion })
    expect(await list.text()).toContain('post_create')
  },
)
