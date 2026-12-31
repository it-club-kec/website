import { randomUUID } from 'node:crypto'
import { afterAll, beforeEach, expect, onTestFinished, test, vi } from 'vitest'
import { z } from 'zod'
import { publicAction, staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { adminOnly } from '@/lib/auth/staff'
import { must } from '@/lib/db/must'
import {
  logIn,
  logInWithApp,
  makePerson,
  passSecondStep,
  removePeople,
  sql,
  tag,
} from '../support/people'
import { browser, newAddress } from '../support/request'

const input = z.strictObject({ note: z.string().trim().min(1, 'Write a note.').max(20) })
const work = vi.fn(async ({ values }: { values: { note: string } }) => values.note)
const forAdmins = staffAction({ name: `test.${tag()}`, roles: adminOnly, input, run: work })
const forEventStaff = staffAction({
  name: `test.${tag()}`,
  right: 'events',
  input,
  limit: { max: 3, seconds: 3600 },
  run: work,
})

beforeEach(() => {
  browser.cookies.clear()
  browser.address = newAddress()
  work.mockClear()
})
afterAll(removePeople)

test('refuses someone who is logged out', async () => {
  expect(await forAdmins({ note: 'hi' })).toMatchObject({ ok: false, problem: 'login' })
  expect(work).not.toHaveBeenCalled()
})

test('refuses a made-up session cookie', async () => {
  browser.cookies.set('sb-127-auth-token', 'base64-eyJhY2Nlc3NfdG9rZW4iOiJhLmIuYyJ9')
  expect(await forAdmins({ note: 'hi' })).toMatchObject({ ok: false, problem: 'login' })
})

test('refuses the wrong role, a waiting account and a switched-off account', async () => {
  for (const person of [
    await makePerson('writer'),
    await makePerson(null),
    await makePerson('admin', 'disabled'),
  ]) {
    await logIn(person)
    expect(await forEventStaff({ note: 'hi' })).toMatchObject({ problem: 'not_allowed' })
  }
  expect(work).not.toHaveBeenCalled()
})

test('lets an admin in only after the second step', async () => {
  await logIn(await makePerson('admin'))
  expect(await forAdmins({ note: 'hi' })).toMatchObject({ ok: false, problem: 'second_step' })
  await passSecondStep()
  expect(await forAdmins({ note: 'hi' })).toEqual({ ok: true, data: 'hi' })
})

test('refuses extra fields and wrong values, then stops after too many tries', async () => {
  await logInWithApp(await makePerson('maintainer'))
  const extra = { note: 'hi', role: 'admin' }
  expect(await forEventStaff(extra)).toMatchObject({ problem: 'invalid' })
  expect(await forEventStaff({ note: ' ' })).toMatchObject({ fields: { note: 'Write a note.' } })
  expect(work).not.toHaveBeenCalled()
  for (let i = 0; i < 3; i++)
    expect(await forEventStaff({ note: 'hi' })).toMatchObject({ ok: true })
  expect(await forEventStaff({ note: 'hi' })).toMatchObject({ problem: 'too_many' })
  expect(work).toHaveBeenCalledTimes(3)
})

test('explains known problems and hides unknown ones', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const failing = (error: Error) =>
    publicAction({
      name: `test.${tag()}`,
      input,
      limits: () => [],
      run: async () => {
        throw error
      },
    })({ note: 'private words' })
  expect(await failing(new ActionProblem('refused', 'Full.'))).toMatchObject({ message: 'Full.' })
  expect(log).not.toHaveBeenCalled()

  const answer = await failing(new Error('password=hunter2'))
  expect(answer).toMatchObject({ ok: false, problem: 'failed' })
  expect(JSON.stringify([answer, log.mock.calls])).not.toMatch(/hunter2|private words/)
  log.mockRestore()
})

test('a double press saves one seat', async () => {
  const slug = `test-${tag()}`
  const event = `(select id from public.events where slug = '${slug}')`
  onTestFinished(() => {
    sql(`delete from private.jobs where payload->>'registration' in
      (select id::text from public.registrations where event_id = ${event})`)
    sql(`delete from public.registrations where event_id = ${event}`)
    sql(`delete from public.events where slug = '${slug}'`)
  })
  sql(`insert into public.events (slug, title, kind, starts_at, ends_at, registration, state)
    values ('${slug}', 'Test', 'talk', now() + interval '1 day', now() + interval '2 days', 'form', 'published')`)
  const save = publicAction({
    name: 'test.seat',
    input: z.strictObject({ requestId: z.uuid(), email: z.email() }),
    limits: ({ email }) => [{ key: email, max: 5, seconds: 60 }],
    run: async ({ values, db }) =>
      must(
        await db.rpc('take_seat', {
          p_request_id: values.requestId,
          p_event_slug: slug,
          p_name: 'Test Person',
          p_email: values.email,
        }),
      ),
  })
  const press = { requestId: randomUUID(), email: `${tag()}@example.test` }
  const [first, second] = await Promise.all([save(press), save(press)])
  expect(first).toMatchObject({ ok: true, data: { result: 'seat' } })
  expect(second).toEqual(first)
  expect(sql(`select count(*) from public.registrations where event_id = ${event}`)).toBe('1')
  expect(sql(`select taken from public.event_seats where event_id = ${event}`)).toBe('1')
})
