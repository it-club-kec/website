import { randomUUID } from 'node:crypto'
import { revalidateTag, updateTag } from 'next/cache'
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { inboxCounts } from '@/features/inbox/queries'
import { answeredRequests, joiningNow, newRequests, waitingPeople } from '@/features/joining/staff'
import {
  answerRequest,
  savePlan,
  setJoining,
  waitingListFile,
} from '@/features/joining/staff-actions'
import { messageList, oneMessage } from '@/features/messages/staff'
import { giveMessage, replyToMessage, setMessageDone } from '@/features/messages/staff-actions'
import { tags } from '@/lib/cache'
import { handlers } from '@/lib/jobs/handlers'
import { fromNepalInput, toNepalInput } from '@/lib/time'
import { logIn, logInWithApp, makePerson, removePeople, sql, type Person } from '../support/people'
import { address, removeMine } from '../support/registrations'
import { browser } from '../support/request'
import { borrowSettings } from '../support/settings'

beforeEach(() => {
  browser.cookies.clear()
  vi.mocked(updateTag).mockClear()
})
afterAll(() => {
  removeMine()
  removePeople()
})

const makeRequest = (email = address()) => ({
  email,
  id: Number(
    sql(`insert into public.join_requests (name, email, semester, interests, message)
      values ('Test Person', '${email}', 2, '{code,events}', 'Hello') returning id`),
  ),
})
const makeMessage = (email = address()) => ({
  email,
  id: Number(
    sql(`insert into public.messages (request_id, name, email, about, body)
      values ('${randomUUID()}', 'Test Person', '${email}', 'partner', 'Line one\nLine two') returning id`),
  ),
})
const requestRow = (id: number) =>
  sql(`select state, reply, decided_by from public.join_requests where id = ${id}`)
const messageRow = (id: number) =>
  sql(`select state, reply, assigned_to from public.messages where id = ${id}`)
const queued = (key: string) =>
  sql(`select count(*) from private.jobs where idempotency_key = '${key}'`)
const inFuture = (hours: number) =>
  toNepalInput(new Date(Date.now() + hours * 3_600_000).toISOString())

async function admin() {
  const person = await makePerson('admin')
  await logInWithApp(person)
  return person
}

test('nobody but an admin past the second step reads or changes anything here', async () => {
  const [request, message] = [makeRequest(), makeMessage()]
  const text = `Stranger ${request.id}`
  const callers: [Person | null, string][] = [
    [null, 'login'],
    [await makePerson('admin', 'disabled'), 'not_allowed'],
    [await makePerson('writer'), 'not_allowed'],
    [await makePerson('maintainer'), 'not_allowed'],
    [await makePerson('admin'), 'second_step'],
  ]
  for (const [caller, problem] of callers) {
    browser.cookies.clear()
    if (caller) await (problem === 'second_step' ? logIn : logInWithApp)(caller)
    for (const answer of [
      await answerRequest({ id: request.id, accept: true, reply: 'Hi' }),
      await setJoining({ open: true }),
      await savePlan({ version: 1, opens: '', closes: '', text }),
      await waitingListFile({ password: caller?.password ?? 'a password' }),
      await replyToMessage({ id: message.id, reply: 'Hi' }),
      await giveMessage({ id: message.id, to: '' }),
      await setMessageDone({ id: message.id, done: true }),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
    if (!caller) continue
    // Past our pages the database still gives nothing.
    expect(await inboxCounts()).toEqual({ requests: 0, messages: 0, waiting: 0 })
    expect(await newRequests()).toEqual([])
    expect((await waitingPeople(0, 10)).people).toEqual([])
    expect(await oneMessage(message.id)).toBeNull()
  }
  expect(requestRow(request.id)).toBe('new||')
  expect(messageRow(message.id)).toBe('new||')
  // Other tests change this shared row meanwhile, so look only for the words of the stranger.
  expect(sql('select to_jsonb(s) from public.site_settings s')).not.toContain(text)
})

test('a request gets one answer, with the words of the first admin', async () => {
  const boss = await admin()
  const { id, email } = makeRequest()
  expect(await answerRequest({ id, accept: true, reply: '  \n ' })).toMatchObject({
    fields: { reply: 'Write a short answer.' },
  })
  expect(requestRow(id)).toBe('new||')

  expect(await answerRequest({ id, accept: true, reply: 'Welcome, Test' })).toMatchObject({
    ok: true,
  })
  expect(await answerRequest({ id, accept: false, reply: 'No' })).toMatchObject({
    ok: false,
    problem: 'refused',
  })
  expect(requestRow(id)).toBe(`accepted|Welcome, Test|${boss.id}`)
  expect(queued(`join_answer/${id}`)).toBe('1')
  expect((await newRequests()).map((row) => row.id)).not.toContain(id)

  const shown = (await answeredRequests(id + 1)).rows[0]
  expect(shown).toMatchObject({
    id,
    email,
    accepted: true,
    about: 'Second semester. Likes Code, Events.',
    emailState: 'waiting',
  })
  sql(`insert into private.email_messages (message_key, kind, address, content_hash, state)
    values ('join_answer/${id}/1', 'join_answer', '${email}', 'h', 'bounced')`)
  expect((await answeredRequests(id + 1)).rows[0]?.emailState).toBe('bounced')
})

test('a message is given to an admin, answered once and done', async () => {
  const boss = await admin()
  const { id } = makeMessage()
  const other = await makePerson('maintainer')
  expect(await giveMessage({ id, to: other.id })).toMatchObject({
    fields: { to: expect.stringContaining('cannot open the inbox') },
  })
  expect(await giveMessage({ id, to: boss.id })).toMatchObject({ ok: true })
  expect((await messageList()).waiting.find((row) => row.id === id)).toMatchObject({
    topic: 'Working together',
    start: 'Line one Line two',
    assignedTo: boss.id,
  })

  expect(await setMessageDone({ id, done: true })).toMatchObject({ ok: true })
  expect(await setMessageDone({ id, done: false })).toMatchObject({ ok: true })
  expect(messageRow(id)).toBe(`new||${boss.id}`)

  expect(await replyToMessage({ id, reply: 'One\n\nTwo ' })).toMatchObject({ ok: true })
  expect(await replyToMessage({ id, reply: 'Again' })).toMatchObject({ problem: 'refused' })
  expect(await oneMessage(id)).toMatchObject({
    reply: 'One\n\nTwo',
    state: 'answered',
    emailState: 'waiting',
    body: 'Line one\nLine two',
  })
  expect(queued(`message_reply/${id}`)).toBe('1')

  await setMessageDone({ id, done: true })
  await setMessageDone({ id, done: false })
  expect((await oneMessage(id))?.state).toBe('answered')
  expect(await giveMessage({ id, to: '' })).toMatchObject({ ok: true })
  expect(messageRow(id)).toMatch(/\|$/)
  expect(await giveMessage({ id: 1_000_000_000, to: '' })).toMatchObject({ problem: 'refused' })
})

describe('joining', () => {
  let putBack = () => {}
  beforeEach(async () => {
    putBack = await borrowSettings()
    return () => putBack()
  })

  test('opening tells everybody who waits, once, and the page changes at once', async () => {
    await admin()
    const email = address()
    sql(`update public.site_settings set joining_open = false`)
    sql(`insert into public.join_waiting_list (email) values ('${email}')`)
    const emails = () =>
      sql(`select count(*) from private.jobs j join public.join_waiting_list w
        on w.turn_id::text = j.payload ->> 'turn' where w.email = '${email}'`)

    expect(await setJoining({ open: true })).toMatchObject({ ok: true })
    expect(await setJoining({ open: true })).toMatchObject({ ok: true })
    expect((await joiningNow()).isOpen).toBe(true)
    expect(emails()).toBe('1')
    expect(updateTag).toHaveBeenCalledWith(tags.site())

    expect(await setJoining({ open: false })).toMatchObject({ ok: true })
    expect((await joiningNow()).isOpen).toBe(false)
  })

  test('joining that opens by itself refreshes the pages through the queue', async () => {
    sql(`update public.site_settings set joining_open = false, joining_closes_at = null,
      joining_opens_at = now() - interval '1 second'`)
    const jobs = () => Number(sql(`select count(*) from private.jobs where kind = 'site.refresh'`))
    const before = jobs()
    sql('select private.joining_tick()')
    expect(sql('select joining_open from public.site_settings')).toBe('t')
    expect(jobs()).toBe(before + 1)
    expect(await handlers['site.refresh']?.({}, false)).toEqual({ result: 'done' })
    expect(revalidateTag).toHaveBeenCalledWith(tags.site(), 'max')
  })

  test('a plan is in Nepal time, in the future and in the right order', async () => {
    await admin()
    sql(`update public.site_settings set joining_open = false`)
    const { version } = await joiningNow()
    const plan = { version, opens: inFuture(5), closes: inFuture(30), text: 'Back in spring.' }
    const wrong = async (more: object, fields: object) =>
      expect(await savePlan({ ...plan, ...more })).toMatchObject({ problem: 'invalid', fields })
    await wrong({ opens: inFuture(-1) }, { opens: expect.stringContaining('over') })
    await wrong({ opens: '', closes: inFuture(-1) }, { closes: expect.stringContaining('over') })
    await wrong({ closes: inFuture(4) }, { closes: 'It has to close after it opens.' })
    await wrong({ opens: 'tomorrow' }, { opens: 'Choose a date and a time.' })
    await wrong({ text: 'a'.repeat(301) }, { text: expect.any(String) })

    expect(await savePlan(plan)).toMatchObject({ ok: true, data: { saved: true } })
    const [date = '', time = ''] = plan.opens.split('T')
    expect(
      sql(`select joining_opens_at = '${fromNepalInput(date, time)}' from public.site_settings`),
    ).toBe('t')
    expect((await joiningNow()).plan).toEqual({
      opens: plan.opens,
      closes: plan.closes,
      text: plan.text,
    })
  })

  test('two admins plan at once: the second one hears of it and nothing is written over', async () => {
    await admin()
    sql(`update public.site_settings set joining_open = false`)
    const { version } = await joiningNow()
    const first = await savePlan({ version, text: 'First' })
    const second = await savePlan({ version, text: 'Second' })
    expect(first).toMatchObject({ data: { saved: true, version: version + 1 } })
    expect(second).toMatchObject({
      data: { saved: false, version: version + 1, current: { text: 'First' } },
    })
    expect((await joiningNow()).plan.text).toBe('First')

    sql(`update public.site_settings set joining_open = true`)
    expect(await savePlan({ version: version + 2, opens: inFuture(5), text: '' })).toMatchObject({
      problem: 'refused',
    })
  })
})

test('the list of emails needs the password again', async () => {
  const boss = await admin()
  const email = address('=cmd')
  sql(`insert into public.join_waiting_list (email, created_at) values ('${email}', '2001-01-01')`)
  expect(await waitingListFile({ password: 'not the password' })).toMatchObject({
    fields: { password: 'This is not your password.' },
  })
  const answer = await waitingListFile({ password: boss.password })
  expect(
    sql(`select action from private.activity where actor = '${boss.id}' order by id desc limit 1`),
  ).toBe('waiting_list_download')
  if (!answer.ok) throw new Error(answer.message)
  expect(answer.data.name).toMatch(/^joining-waiting-list-\d{4}-\d\d-\d\d\.csv$/)
  expect(answer.data.text).toContain(`,'${email},1 January 2001,Waiting\r\n`)
  expect(sql(`select count(*) from auth.sessions where user_id = '${boss.id}'`)).toBe('1')
})
