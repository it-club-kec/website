import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { clearGroup, forgetContacts, sendToGroup, type Person } from '@/lib/email/group'
import type { GroupService } from '@/lib/email/group-service'
import { loggedMail } from '@/lib/email/provider'
import { dailyEmails, type Outcome } from '@/lib/email/send'
import { handlers } from '@/lib/jobs/handlers'
import { contactId } from '@/lib/links'
import { startFakeResend } from '../support/fake-resend'
import { sql, tag } from '../support/people'
import {
  address,
  giveBackQuota,
  makeEvent,
  makePlace,
  mine,
  removeMine,
  takenByMine,
} from '../support/registrations'

const service = vi.hoisted(() => ({ groups: {} as object }))
vi.mock('@/lib/email/group-service', async (load) => ({
  ...(await load<typeof import('@/lib/email/group-service')>()),
  groupService: service.groups,
}))

let resend: Awaited<ReturnType<typeof startFakeResend>>

beforeAll(async () => {
  resend = await startFakeResend()
  const { resendGroups } = await import('@/lib/email/group-service')
  const url = resend.url.replace('/emails', '')
  const real: GroupService = resendGroups({ apiKey: 'made-up', url, limitMs: 1000 })
  Object.assign(service.groups, real)
}, 120_000)
beforeEach(() => {
  // Whatever others already sent today on this database.
  Object.assign(dailyEmails, { all: 100_000, bulk: 100_000 })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  resend.segments.clear()
  resend.broadcasts.clear()
  resend.groupMail.length = 0
  resend.calls.length = 0
  resend.trouble = undefined
  // One group at a time, also after a test that stops in the middle.
  sql(`update private.email_groups set step = 'dropped'
    where group_key like '%${mine}%' and step <> 'cleared'`)
})
afterAll(() => {
  sql(`delete from private.jobs where kind = 'email.group_clear' and payload ->> 'group' in
    (select id::text from private.email_groups where group_key like '%${mine}%')`)
  sql(`update private.email_groups set step = 'cleared' where group_key like '%${mine}%'`)
  const { used, bulk } = takenByMine()
  removeMine()
  giveBackQuota(used, bulk)
  resend?.stop()
})

/** They left the list of people who want news. Takes the mark away again. */
const tookOffTheList = (email: string) =>
  sql(`with gone as (delete from private.contacts_left where person = '${contactId(email)}' returning 1)
    select count(*) from gone`) === '1'

const some = (count: number): Person[] =>
  Array.from({ length: count }, (_, id) => ({ id: id + 1, email: address(), name: 'Asha Rai' }))

/** Asks again until it is not "soon", like the worker. `alone` is who gets their own email. */
async function send(people: Person[], more: Partial<Parameters<typeof sendToGroup>[0]> = {}) {
  const alone: string[] = []
  const done = new Set<number>()
  const key = more.key ?? `news/${mine}/${tag()}`
  let outcome: Outcome = { result: 'soon' }
  for (let turn = 0; turn < 5 && outcome.result === 'soon'; turn += 1) {
    outcome = await sendToGroup({
      key,
      kind: 'news',
      people,
      write: ({ name, stopLink }) => ({
        subject: 'News',
        html: `<p>Hi ${name}</p><a href="${stopLink}">Stop</a>`,
        text: `Hi ${name}, ${stopLink}`,
      }),
      onSent: async (ids) => ids.forEach((id) => done.add(id)),
      alone: async (rest) => {
        alone.push(...rest.map(({ email }) => email))
        return { result: 'done' }
      },
      ...more,
    })
  }
  return { outcome, alone, done, key }
}
const reached = () => resend.groupMail.map(({ to }) => to).sort()
const addresses = (people: Person[]) => people.map(({ email }) => email).sort()

test('one email reaches everybody once, with their first name, and a repeat sends nothing', async () => {
  const people = some(25)
  people[0]!.name = '"><b>Eve</b>'
  const { outcome, done, alone, key } = await send(people)
  expect(outcome.result).toBe('done')
  expect(reached()).toEqual(addresses(people))
  expect(done.size).toBe(25)
  expect(alone).toEqual([])
  const words = resend.groupMail.map(({ text }) => text).join()
  expect(words).toContain('Hi Asha, {{{RESEND_UNSUBSCRIBE_URL}}}')
  expect(words).not.toContain('<b>')
  await send(people, { key })
  expect(resend.groupMail).toHaveLength(25)
})

test.each([
  ['POST /segments', 'takes it and dies'],
  ['POST /contacts/imports', 'takes it and answers 500'],
  ['GET /segments/', 'too busy'],
  ['POST /broadcasts', 'takes it and dies'],
] as const)('trouble at "%s" (%s) sends nothing twice', async (at, does) => {
  const people = some(5)
  resend.trouble = { at, does }
  expect((await send(people)).outcome.result).toBe('done')
  expect(reached()).toEqual(addresses(people))
})

test.each(['takes it and dies', 'takes it and answers 500', 'too busy'] as const)(
  'the send itself: "%s" does not make a second one',
  async (does) => {
    const people = some(5)
    const { addDraft } = service.groups as GroupService
    const spy = vi.spyOn(service.groups as GroupService, 'addDraft')
    spy.mockImplementation(async (...all) => {
      const id = await addDraft(...all)
      resend.trouble = { at: `POST /broadcasts/${id}/send`, does }
      spy.mockRestore()
      return id
    })
    expect((await send(people)).outcome.result).toBe('done')
    expect(reached()).toEqual(addresses(people))
  },
)

test('who stopped gets no news, and gets alone what they have to know', async () => {
  const people = some(4)
  const [here, there] = people as [Person, Person]
  sql(`insert into private.group_stops (address) values ('${here.email}')`)
  resend.contacts.set(there.email, { name: 'Asha', unsubscribed: true })
  const news = await send(people)
  expect(reached()).toEqual(addresses(people.slice(2)))
  expect(news.alone).toEqual([])
  expect(news.done.size).toBe(4)
  expect(sql(`select count(*) from private.group_stops where address = '${there.email}'`)).toBe('1')
  expect(tookOffTheList(there.email)).toBe(true)

  await clearIt(news.key)
  resend.groupMail.length = 0
  const change = await send(people, { mustArrive: true })
  expect(change.alone.sort()).toEqual(addresses([here, there]))
  expect(reached()).toEqual(addresses(people.slice(2)))
})

test('a stop that we find only when Resend forgets somebody counts too', async () => {
  const [stopped, other] = [address(), address()]
  for (const email of [stopped, other]) {
    sql(
      `insert into private.group_contacts (address, last_at) values ('${email}', now() - interval '36 days')`,
    )
    resend.contacts.set(email, { name: 'Asha', unsubscribed: email === stopped })
  }
  expect(await forgetContacts()).toEqual({ result: 'done' })
  expect([resend.contacts.has(stopped), resend.contacts.has(other)]).toEqual([false, false])
  expect(
    sql(`select address from private.group_stops where address in ('${stopped}', '${other}')`),
  ).toBe(stopped)
  expect([tookOffTheList(stopped), tookOffTheList(other)]).toEqual([true, false])
})

const clearIt = (key: string) =>
  clearGroup(Number(sql(`select id from private.email_groups where group_key = '${key}'`)))

const segments = () => [...resend.segments.values()].map(({ name }) => name.split('/')[0])
const stepOf = (key: string) =>
  sql(`select step from private.email_groups where group_key = '${key}'`)
const setBroadcast = (status: string) => {
  const last = [...resend.broadcasts.values()].at(-1)
  if (last) last.status = status
}

test('a segment stays while its emails can still be on their way, and they never pile up', async () => {
  resend.segments.set(randomUUID(), { name: 'made by hand', people: new Set() })
  resend.segments.set(randomUUID(), { name: 'website: left over', people: new Set() })
  const first = await send(some(3))
  setBroadcast('queued')
  expect(await clearIt(first.key)).toMatchObject({ result: 'later' })
  expect((await send(some(3))).outcome.result).toBe('done')
  expect(segments()).toEqual(['made by hand', 'website: news', 'website: news'])
  setBroadcast('queued')
  expect((await send(some(3))).outcome).toMatchObject({ result: 'soon' })
  expect(segments()).toHaveLength(3)

  resend.broadcasts.forEach((broadcast) => (broadcast.status = 'sent'))
  expect(await clearIt(first.key)).toEqual({ result: 'done' })
  expect((await send(some(3))).outcome.result).toBe('done')
  expect(segments()).toHaveLength(3)
})

test('a third group waits only until Resend says "sent"', async () => {
  const [first, second] = [await send(some(3)), await send(some(3))]
  resend.broadcasts.forEach((broadcast) => (broadcast.status = 'queued'))
  const key = `news/${mine}/${tag()}`
  expect((await send(some(3), { key })).outcome.result).toBe('soon')
  // The younger one is first at Resend, so that one goes.
  setBroadcast('sent')
  expect((await send(some(3), { key })).outcome.result).toBe('done')
  expect([stepOf(first.key), stepOf(second.key)]).toEqual(['sent', 'cleared'])
  expect(resend.groupMail).toHaveLength(9)
})

test('news that is urgent never waits for a rest', async () => {
  const urgent = { mustArrive: true, isUrgent: true }
  const [first, second] = [await send(some(3)), await send(some(3))]
  resend.broadcasts.forEach((broadcast) => (broadcast.status = 'queued'))
  const few = some(30)
  const short = await send(few, urgent)
  expect([short.outcome.result, short.done.size]).toEqual(['done', 30])
  expect(short.alone.sort()).toEqual(addresses(few))
  expect([stepOf(first.key), stepOf(second.key)]).toEqual(['sent', 'sent'])

  // Too many for one to one, so the oldest makes room.
  const many = await send(some(41), urgent)
  expect([many.outcome.result, many.alone.length]).toEqual(['done', 0])
  expect([stepOf(first.key), stepOf(second.key)]).toEqual(['cleared', 'sent'])

  // No room in the day for the short one either.
  dailyEmails.all = 0
  resend.broadcasts.forEach((broadcast) => (broadcast.status = 'queued'))
  const full = await send(few, urgent)
  expect([full.outcome.result, full.alone.length]).toEqual(['done', 0])
  expect([stepOf(second.key), stepOf(many.key)]).toEqual(['cleared', 'sent'])
})

test('an unclear group keeps its segment for 30 minutes', async () => {
  const { stateOf } = service.groups as GroupService
  const spy = vi.spyOn(service.groups as GroupService, 'stateOf').mockResolvedValue('stopped')
  resend.trouble = { at: 'POST /broadcasts/', does: 'takes it and dies' }
  const unclear = await send(some(3))
  spy.mockRestore()
  Object.assign(service.groups, { stateOf })
  setBroadcast('queued')
  expect(unclear.outcome.result).toBe('unknown')
  expect((await send(some(3))).outcome.result).toBe('done')
  setBroadcast('queued')
  expect(segments()).toHaveLength(2)
  expect((await send(some(3))).outcome.result).toBe('soon')

  sql(`update private.email_groups set ended_at = now() - interval '31 minutes'
    where group_key = '${unclear.key}'`)
  expect((await send(some(3))).outcome.result).toBe('done')
  expect(segments()).toHaveLength(2)
  expect(stepOf(unclear.key)).toBe('unknown')
})

test('a broadcast that was stopped does not count as sent, and nobody gets it twice', async () => {
  const people = some(3)
  const { key } = await send(people)
  setBroadcast('canceled')
  expect(await clearIt(key)).toMatchObject({ result: 'unknown' })
  expect(
    sql(`select distinct state from private.email_messages where address in
    (${people.map(({ email }) => `'${email}'`).join()})`),
  ).toBe('unknown')
  expect(segments()).toEqual([])
  expect((await send(people, { key })).alone).toEqual([])
})

test('when the send stays unclear, whoever was never in the segment gets it alone', async () => {
  const people = some(4)
  const outsider = people[0]!
  sql(
    `insert into private.email_suppressions (address, reason) values ('${outsider.email}', 'bounce')`,
  )
  const { stateOf } = service.groups as GroupService
  const spy = vi.spyOn(service.groups as GroupService, 'stateOf').mockResolvedValue('stopped')
  resend.trouble = { at: 'POST /broadcasts/', does: 'takes it and dies' }
  try {
    const { outcome, alone } = await send(people)
    expect(outcome.result).toBe('unknown')
    expect(alone).toEqual([outsider.email])
  } finally {
    spy.mockRestore()
    Object.assign(service.groups, { stateOf })
  }
  expect(reached()).toEqual(addresses(people.slice(1)))
})

test('a group that nobody needs any more frees the way at once', async () => {
  const key = `news/${mine}/${tag()}`
  resend.trouble = { at: 'GET /segments/', does: 'too busy' }
  const once = { key, kind: 'news', write: () => ({ subject: 'x', html: 'x', text: 'x' }) }
  await sendToGroup({ ...once, people: some(2) })
  expect(stepOf(key)).toBe('ready')
  await sendToGroup({ ...once, people: [] })
  expect(stepOf(key)).toBe('dropped')

  // Too late after sending: its segment still gets its clean-up.
  const late = await send(some(2), { isLate: () => resend.groupMail.length > 0 })
  expect(late.outcome.result).toBe('done')
  expect(
    sql(`select count(*) from private.jobs where kind = 'email.group_clear' and payload ->> 'group' =
    (select id::text from private.email_groups where group_key = '${late.key}')`),
  ).toBe('1')
})

test('somebody who leaves while the group fills gets nothing', async () => {
  const people = some(4)
  const key = `news/${mine}/${tag()}`
  resend.trouble = { at: 'GET /segments/', does: 'too busy' }
  const once = { key, kind: 'news', write: () => ({ subject: 'x', html: 'x', text: 'x' }) }
  expect(await sendToGroup({ ...once, people })).toMatchObject({ result: 'soon' })
  await send(people.slice(1), { key })
  expect(reached()).toEqual(addresses(people.slice(1)))
})

test('without a way of their own, the others get it by one email each, with a link to stop', async () => {
  const people = some(2).map((person) => ({
    ...person,
    stopLink: 'https://club.example/news/leave',
    oneClickLink: 'https://club.example/api/leave',
  }))
  resend.trouble = { at: 'POST /contacts/imports', does: 'refuses' }
  loggedMail.length = 0
  const { outcome, key } = await send(people, { alone: undefined })
  expect(outcome.result).toBe('done')
  await send(people, { alone: undefined, key })
  expect(loggedMail.map(({ to }) => to).sort()).toEqual(addresses(people))
  expect(loggedMail[0]?.text).toContain('Hi Asha Rai, https://club.example/news/leave')
  expect(loggedMail[0]?.headers).toMatchObject({
    'List-Unsubscribe': '<https://club.example/api/leave>',
  })
})

test('when the service says no, everybody gets their own', async () => {
  const people = some(3)
  resend.trouble = { at: 'POST /contacts/imports', does: 'refuses' }
  const { alone, outcome } = await send(people)
  expect(outcome.result).toBe('done')
  expect(alone.sort()).toEqual(addresses(people))
  expect(reached()).toEqual([])
})

test('1,000 people alone take one step', async () => {
  const people = some(1000)
  resend.trouble = { at: 'POST /segments', does: 'refuses' }
  let steps = 0
  const { outcome, done } = await send(people, {
    alone: async (rest) => {
      steps += rest.length === 1000 ? 1 : 100
      return { result: 'done' }
    },
  })
  expect(outcome.result).toBe('done')
  expect([steps, done.size]).toEqual([1, 1000])
  // They fill the 1,000 contacts of the plan.
  sql(`delete from private.group_contacts where address like '%@${mine}.example.test'`)
})

test('who stopped such emails gets no letter of a small event either', async () => {
  const { id: event } = makeEvent()
  const [one, two] = [makePlace(event), makePlace(event)]
  sql(`insert into private.group_stops (address) values ('${one.email}')`)
  const letter = Number(
    sql(`insert into public.event_letters (request_id, event_id, audience, subject, body)
      values (gen_random_uuid(), ${event}, 'everyone', 'Bring a laptop', 'And a charger.') returning id`),
  )
  loggedMail.length = 0
  for (const { id: registration } of [one, two]) {
    expect(await handlers['email.event_letter']?.({ registration, letter }, false)).toMatchObject({
      result: 'done',
    })
  }
  await handlers['email.event_changed']?.({ registration: one.id }, false)
  expect(loggedMail.map(({ to, kind }) => [to, kind])).toEqual([
    [two.email, 'event_letter'],
    [one.email, 'event_changed'],
  ])
})

test('a change for a full event is one email, with the old plan and no private link', async () => {
  const { id: event } = makeEvent()
  const people = Array.from({ length: 22 }, () => makePlace(event))
  sql(`insert into public.event_told (event_id, round, starts_at, ends_at, place, before_starts_at,
    before_ends_at, before_place) select id, 2, starts_at, ends_at, 'Hall B', starts_at, ends_at,
    'Old room' from public.events where id = ${event}`)
  sql(`update public.events set place = 'Hall B' where id = ${event}`)
  const job = { kind: 'event_changed', event, end: 'round-2', payload: {}, expires: null }
  expect(await handlers['email.group']?.(job, false)).toMatchObject({ result: 'done' })
  expect(reached()).toEqual(people.map(({ email }) => email).sort())
  const text = resend.groupMail[0]?.text ?? ''
  expect(text).toContain('Old room')
  expect(text).toContain('Hall B')
  for (const { publicId } of people) expect(text).not.toContain(publicId)
  // It does not rest during the next test.
  sql(
    `update private.email_groups set step = 'cleared' where group_key = 'event_changed/${event}/round-2'`,
  )
})
