import { expect, test } from 'vitest'
import { clientById, clientName } from './clients'
import { registerClient } from './register'

const claude = 'https://claude.ai/oauth/mcp-oauth-client-metadata'
const code = 'https://claude.ai/oauth/claude-code-client-metadata'

test('knows only the tools on our list', () => {
  expect(clientById(claude)).toMatchObject({ key: 'claude', place: 'claude.ai' })
  for (const id of [`${claude}?x`, 'https://evil.example/client', '', undefined, 'claude']) {
    expect(clientById(id)).toBeNull()
  }
  expect(clientName('claude-code')).toBe('Claude Code')
  expect(clientName('constructor')).toBe('an AI tool')
})

test('answers only to the address of that tool', () => {
  const back = 'https://claude.ai/api/mcp/auth_callback'
  expect(clientById(claude)?.canReturnTo(back)).toBe(true)
  for (const wrong of [
    `${back}/`,
    `${back}?a=b`,
    'https://claude.ai.evil.example/api/mcp/auth_callback',
    'http://localhost:1234/callback',
    '',
  ]) {
    expect(clientById(claude)?.canReturnTo(wrong)).toBe(false)
  }
  for (const own of ['http://localhost:51234/callback', 'http://127.0.0.1/callback']) {
    expect(clientById(code)?.canReturnTo(own)).toBe(true)
  }
  for (const wrong of [
    back,
    'http://localhost:1@evil.example/callback',
    'http://localhost.evil.example/callback',
    'https://localhost/callback',
    'http://localhost:1/other',
    'http://localhost:1/callback#x',
    'http://localhost:1/callback\n',
    'http://localhost:99999/callback',
    'http://localhost:0/callback',
  ]) {
    expect(clientById(code)?.canReturnTo(wrong)).toBe(false)
  }
})

test.each([
  ['https://chatgpt.com/oauth/codex/client.json', 'http://127.0.0.1:50123/callback'],
  [
    'https://antigravity.google/oauth/client-metadata.json',
    'https://antigravity.google/oauth-callback',
  ],
  ['https://vscode.dev/oauth/client-metadata.json', 'http://127.0.0.1:33418/'],
  ['https://zed.dev/oauth/client-metadata.json', 'http://127.0.0.1:50123/callback'],
  ['https://opencode.ai/oauth/opencode/client.json', 'http://127.0.0.1:19876/mcp/oauth/callback'],
])('%s answers to its own address only', (id, own) => {
  const { canReturnTo } = clientById(id)!
  expect(canReturnTo(own)).toBe(true)
  for (const wrong of [
    'https://evil.example/callback',
    'https://vscode.dev/redirect',
    'cursor://anysphere.cursor-mcp/oauth/callback',
    `${own}x`,
    `${own}?to=https://evil.example`,
    own.replace('://', '://me@'),
  ]) {
    expect(canReturnTo(wrong)).toBe(false)
  }
})

const loopback = 'http://localhost:7777/oauth/callback'
test('a tool that registers gets an ID, and its answer stays on the computer', () => {
  const cursor = [
    'cursor://anysphere.cursor-mcp/oauth/callback',
    'https://www.cursor.com/agents/mcp/oauth/callback',
    'http://localhost:8787/callback',
  ]
  const sent = { client_name: 'Cursor', redirect_uris: cursor, scope: '', software_id: 'x' }
  const registered = registerClient(sent)!
  expect(registered).toMatchObject({ redirect_uris: cursor, token_endpoint_auth_method: 'none' })
  const { name, canReturnTo } = clientById(registered.client_id)!
  expect(name).toBe('Cursor')
  expect(cursor.map(canReturnTo)).toEqual([true, false, true])

  for (const client_name of ['Claude', 'KEC IT Club', '<b>', 7, undefined]) {
    const strange = registerClient({ client_name, redirect_uris: [loopback] })!
    expect(clientById(strange.client_id)).toMatchObject({ key: 'program', name: 'an AI tool' })
  }
  expect(
    clientById(registerClient({ client_name: 'Cline', redirect_uris: [loopback] })!.client_id)
      ?.name,
  ).toBe('Cline')
})

test('refuses to register an answer that leaves the computer', () => {
  for (const address of [
    'https://evil.example/callback',
    'http://localhost.evil.example/callback',
    'http://localhost:1@evil.example/callback',
    'http://localhost:1/callback?to=https://evil.example',
    'http://localhost:1/callback#x',
    'http://localhost:1\\@evil.example/callback',
    'http://localhost:99999/callback',
    'http://10.0.0.1/callback',
    'https://localhost/callback',
    'javascript:alert(1)',
    'cursor://anysphere.cursor-mcp/oauth/callback?x',
    'http://localhost:1/%2f%2fevil.example',
    '',
  ]) {
    expect(registerClient({ client_name: 'Cursor', redirect_uris: [address] }), address).toBeNull()
  }
  for (const sent of [null, [], 'x', {}, { redirect_uris: [] }, { redirect_uris: loopback }]) {
    expect(registerClient(sent)).toBeNull()
  }
  expect(registerClient({ redirect_uris: Array(11).fill(loopback) })).toBeNull()
  for (const own of ['http://[::1]:5000/callback', 'http://127.0.0.1:1456/mcp/oauth/callback']) {
    expect(registerClient({ redirect_uris: [own] }), own).not.toBeNull()
  }
})
