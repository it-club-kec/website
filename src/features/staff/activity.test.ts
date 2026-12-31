import { readFileSync, globSync } from 'node:fs'
import { expect, test } from 'vitest'
import { activityLine, areas, type ActivityRow } from './activity'

const row = (values: Partial<ActivityRow>): ActivityRow => ({
  id: 1,
  at: '2027-02-14T04:15:00Z',
  actor: 'a',
  actor_name: 'Test Person',
  action: 'update',
  table_name: null,
  row_id: null,
  fields: null,
  details: {},
  title: null,
  can_return: false,
  ...values,
})

test('says who did what', () => {
  expect(activityLine(row({ table_name: 'events' })).text).toBe('Test Person changed an event')
  const names = new Map([['b', 'Other Person']])
  const reset = row({ action: 'second_step_reset', details: { account: 'b' } })
  expect(activityLine(reset, names).text).toBe('Test Person reset the second step of Other Person')
  expect(activityLine(reset).text).toBe('Test Person reset the second step of someone')
  const role = row({ table_name: 'staff_accounts', row_id: 'b', fields: ['asked_for', 'role'] })
  expect(activityLine(role, names)).toMatchObject({
    text: 'Test Person changed the account of Other Person',
    fields: 'Changed: asked for, role',
  })
  expect(activityLine(row({ actor_name: null, action: 'delete', table_name: 'photos' })).text).toBe(
    'Someone who left deleted a photo in an album',
  )
})

test('says that a change was made with AI', () => {
  const line = row({ action: 'insert', table_name: 'posts', details: { ai: true }, title: 'Git' })
  expect(activityLine(line).text).toBe('Test Person added a guide or article: Git with AI')
})

test('says which AI tool a person used', () => {
  const names = new Map([['b', 'Other Person']])
  const line = (action: string, details: object) =>
    activityLine(row({ action, details: { client: 'claude', ...details } }), names).text
  expect(line('ai_tool', { tool: 'my_access' })).toBe(
    'Test Person worked with Claude, tool my_access',
  )
  expect(line('ai_for', { from: 'nobody', to: 'super_admins' })).toBe(
    'Test Person changed who may use AI tools: from “Nobody” to “Only super admins”',
  )
  expect(line('ai_disconnected', { account: 'a' })).toBe('Test Person disconnected Claude')
  expect(line('ai_disconnected', { account: 'b' })).toBe(
    'Test Person disconnected Claude of Other Person',
  )
})

test('says what was done to an account, and which role was given', () => {
  const names = new Map([['b', 'Other Person']])
  const line = (role: string | null, status: string, was: string, known = names) =>
    activityLine(
      row({
        table_name: 'staff_accounts',
        row_id: 'b',
        fields: ['role'],
        details: { role, status, was },
      }),
      known,
    )
  const text = (...values: Parameters<typeof line>) => line(...values).text
  expect(line('writer', 'active', 'pending')).toMatchObject({
    text: 'Test Person let Other Person in as Writer',
    fields: '',
  })
  expect(text('admin', 'active', 'active')).toBe('Test Person made Other Person Admin')
  expect(text('admin', 'active', 'disabled')).toBe(
    'Test Person switched on the account of Other Person as Admin',
  )
  expect(text('writer', 'disabled', 'active')).toBe(
    'Test Person switched off the account of Other Person',
  )
  const rights = row({
    table_name: 'staff_accounts',
    row_id: 'b',
    fields: ['rights'],
    details: {
      role: 'maintainer',
      status: 'active',
      was: 'active',
      plus: ['publish'],
      minus: ['scores'],
    },
  })
  expect(activityLine(rights, names)).toMatchObject({
    text: 'Test Person changed the rights of Other Person',
    fields: 'Added: publishing. Taken away: scores',
  })
  const outside = { role: 'writer', status: 'active', was: 'active', writer_from: 'community' }
  expect(
    activityLine({ ...rights, fields: ['writer_from'], details: outside }, names),
  ).toMatchObject({ text: 'Test Person made Other Person Community writer', fields: '' })
  expect(text(null, 'disabled', 'pending')).toBe('Test Person declined Other Person')
  expect(text(null, 'disabled', 'pending', new Map())).toBe('Test Person declined someone')
})

test.each([
  ['posts', { state: 'published', was: 'in_review' }, 'published a guide or article: Git'],
  ['posts', { state: 'draft', was: 'published' }, 'took off the site a guide or article: Git'],
  ['pages', { trash: true }, 'deleted a page: Git'],
  ['pages', { trash: false, state: 'draft', was: 'published' }, 'brought back a page: Git'],
  ['notices', {}, 'changed a notice: Git'],
])('names the thing in %s and says what happened: %j', (table_name, details, text) => {
  const line = activityLine(row({ table_name, details, title: 'Git', fields: ['state'] }))
  expect(line.text).toBe(`Test Person ${text}`)
  expect(line.fields).toBe(Object.keys(details).length ? '' : 'Changed: state')
})

test('a request to join tells the answer and never the name', () => {
  const details = { state: 'accepted', was: 'new' }
  expect(activityLine(row({ table_name: 'join_requests', details })).text).toBe(
    'Test Person accepted a request to join',
  )
})

test('no table and no action stands under two filters', () => {
  const all = Object.values(areas).flatMap(({ tables, actions }) => [...tables, ...actions])
  expect(new Set(all).size).toBe(all.length)
})

// The migrations are private, so this runs only where they are.
const migrations = globSync('supabase/migrations/*.sql').map((file) => readFileSync(file, 'utf8'))
test.runIf(migrations.length > 0)('knows every action the database saves by name', () => {
  const names = migrations.flatMap((text) =>
    [...text.matchAll(/private\.log\('(\w+)'/g)].map(([, name]) => name!),
  )
  expect(names.length).toBeGreaterThan(0)
  for (const action of names) {
    expect(activityLine(row({ action })).text, action).not.toContain('something')
    expect(Object.values(areas).flatMap(({ actions }): string[] => [...actions])).toContain(action)
  }
})

test('columns that change by themselves are not named', () => {
  const fields = (names: string[]) =>
    activityLine(row({ action: 'update', table_name: 'pages', fields: names })).fields
  expect(fields(['search', 'title', 'updated_at'])).toBe('Changed: title')
  expect(fields(['search'])).toBe('')
})
