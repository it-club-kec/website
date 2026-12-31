import { randomUUID } from 'node:crypto'
import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { saveDetails, tellChange } from '@/features/events/actions'
import { eventForStaff } from '@/features/events/staff'
import { emailsOf, peopleOf } from '@/features/registration/people'
import {
  addPerson,
  downloadPeople,
  removePerson,
  sendTest,
  writeToPeople,
} from '@/features/registration/staff-actions'
import { tags } from '@/lib/cache'
import { loggedMail } from '@/lib/email/provider'
import { dailyEmails } from '@/lib/email/send'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { address, giveBackQuota, makeEvent, makePlace, removeMine } from '../support/registrations'
import { browser } from '../support/request'
import { triedBefore } from '../support/server'

const maintainer = await makePerson('maintainer')
beforeEach(() => logInWithApp(maintainer))
afterAll(() => {
  removeMine()
  removePeople()
})
vi.spyOn(console, 'info').mockImplementation(() => {})

// Everybody on this database shares the count of the day, and it can be full.
Object.assign(dailyEmails, { all: 100_000, bulk: 100_000 })

const letter = { subject: 'Bring a charger', message: 'The lab has few sockets.' }
const jobsOf = (event: number) =>
  sql(`select count(*) from private.jobs where kind = 'email.event_letter' and payload ->> 'registration'
    in (select id::text from public.registrations where event_id = ${event})`)
const lines = (action: string) =>
  sql(
    `select count(*) from private.activity where action = '${action}' and actor = '${maintainer.id}'`,
  )

test('only maintainers and admins past the second step get to the people of an event', async () => {
  const { id: event } = makeEvent()
  const { id } = makePlace(event)
  const people = [
    { who: null, problem: 'login' },
    { who: await makePerson('writer'), problem: 'not_allowed' },
    { who: await makePerson('maintainer', 'disabled'), problem: 'not_allowed' },
    { who: await makePerson('admin'), problem: 'second_step' },
  ]
  for (const { who, problem } of people) {
    browser.cookies.clear()
    if (who) await (problem === 'second_step' ? logIn : logInWithApp)(who)
    for (const answer of [
      await addPerson({ event, requestId: randomUUID(), name: 'Asha', email: address() }),
      await removePerson({ id, event }),
      await writeToPeople({ event, requestId: randomUUID(), to: 'seat', ...letter }),
      await sendTest({ event, ...letter }),
      await downloadPeople({ event, password: who?.password ?? 'made up' }),
      await tellChange({ id: event }),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
  }
  await logInWithApp(maintainer)
  expect((await peopleOf(event)).map(({ state }) => state)).toEqual(['seat'])
  expect(jobsOf(event)).toBe('0')
})

test('a person is added once, not past the limit, and the next one moves up after a removal', async () => {
  const { id: event } = makeEvent({ seats: 1, waitingList: true })
  const add = (email = address()) =>
    addPerson({ event, requestId: randomUUID(), name: 'Asha Rai', email })
  const email = address()
  expect(await add(email)).toMatchObject({ ok: true })
  expect(await add(email.toUpperCase())).toMatchObject({
    ok: false,
    fields: { email: 'This email is on the list already.' },
  })
  expect(await add()).toMatchObject({ ok: false, problem: 'refused' })
  const waiting = makePlace(event, { state: 'waiting' })
  const [first] = await peopleOf(event)
  expect(await removePerson({ id: first!.id, event })).toMatchObject({ ok: true })
  expect((await peopleOf(event)).map(({ email, state }) => [email, state])).toEqual([
    [email, 'cancelled'],
    [waiting.email, 'seat'],
  ])
})

test('a person is removed only from their own event', async () => {
  const [{ id: event }, { id: other }] = [makeEvent(), makeEvent()]
  const { id } = makePlace(event)
  expect(await removePerson({ id, event: other })).toMatchObject({ ok: false, problem: 'refused' })
  expect((await peopleOf(event)).map(({ state }) => state)).toEqual(['seat'])
})

test('visitors see the free seats at once after adding and removing', async () => {
  const { id: event, slug } = makeEvent({ seats: 1 })
  const steps = [
    () => addPerson({ event, requestId: randomUUID(), name: 'Asha', email: address() }),
    async () => removePerson({ id: (await peopleOf(event))[0]!.id, event }),
  ]
  for (const step of steps) {
    vi.mocked(updateTag).mockClear()
    expect(await step()).toMatchObject({ ok: true })
    const cleared = vi.mocked(updateTag).mock.calls.map(([name]) => name)
    expect(cleared).toEqual(expect.arrayContaining([tags.events(), tags.event(slug)]))
  }
})

test('writing, testing and downloading have their own limit', async () => {
  const { id: event } = makeEvent()
  makePlace(event)
  const tenMinutes = 10 * 60
  const actions = [
    [
      'people.write',
      10,
      () => writeToPeople({ event, requestId: randomUUID(), to: 'seat', ...letter }),
    ],
    ['people.write_test', 5, () => sendTest({ event, ...letter })],
    ['people.download', 10, () => downloadPeople({ event, password: 'a wrong one' })],
  ] as const
  for (const [name, max, run] of actions) {
    const person = await makePerson('maintainer')
    await logInWithApp(person)
    triedBefore(`${name}:${person.id}`, max - 1, tenMinutes)
    expect((await run()).ok, name).toBe(name !== 'people.download')
    expect(await run(), name).toMatchObject({ ok: false, problem: 'too_many' })
  }
  giveBackQuota(1, 1)
})

test('the list needs the own password, holds no formula, and leaves a line in Activity', async () => {
  const { id: event } = makeEvent()
  makePlace(event, { name: '=HYPERLINK("https://evil.example")' })
  makePlace(event, { name: 'सीता राई' })
  const before = Number(lines('people_download'))
  expect(await downloadPeople({ event, password: 'a wrong one' })).toMatchObject({
    ok: false,
    fields: { password: 'This is not your password.' },
  })
  expect(lines('people_download')).toBe(String(before))
  const sessions = () =>
    sql(`select count(*) from auth.sessions where user_id = '${maintainer.id}'`)
  const loggedIn = sessions()
  const answer = await downloadPeople({ event, password: maintainer.password })
  // Checking the password opens a session of its own, and nobody would ever end it.
  expect(sessions()).toBe(loggedIn)
  if (!answer.ok) throw new Error(answer.message)
  expect(answer.data.name).toMatch(/^[a-z0-9-]+-people-\d{4}-\d\d-\d\d\.csv$/)
  const [head, formula, nepali] = answer.data.text.split('\r\n')
  expect(head).toBe('\uFEFF"Name","Email","Status","Signed up","Came at"')
  expect(formula).toMatch(/^"'=HYPERLINK/)
  expect(nepali).toMatch(/^"सीता राई",".+@.+","Coming","\d{4}-\d\d-\d\d \d\d:\d\d",""$/)
  expect(lines('people_download')).toBe(String(before + 1))
})

test('staff write to a group once, and see what became of each email', async () => {
  const { id: event } = makeEvent()
  const [one, two] = [makePlace(event), makePlace(event)]
  makePlace(event, { state: 'waiting' })
  const message = { event, requestId: randomUUID(), to: 'seat' as const, ...letter }
  expect(await writeToPeople(message)).toEqual({ ok: true, data: { people: 2 } })
  expect(await writeToPeople(message)).toEqual({ ok: true, data: { people: 2 } })
  expect(jobsOf(event)).toBe('2')
  expect(await writeToPeople({ ...message, requestId: randomUUID(), to: 'came' })).toMatchObject({
    ok: false,
    fields: { to: 'There is nobody in this group.' },
  })
  sql(`update private.jobs set waits_for_quota = true where kind = 'email.event_letter'
    and payload ->> 'registration' = '${two.id}'`)
  const states = (await emailsOf(event)).map(({ person, kind, state }) => [person, kind, state])
  expect(states).toEqual([
    [one.id, 'event_letter', 'waiting'],
    [two.id, 'event_letter', 'tomorrow'],
  ])
})

test('a test email goes only to the person who asks', async () => {
  const { id: event } = makeEvent()
  makePlace(event)
  const before = loggedMail.length
  expect(await sendTest({ event, ...letter })).toEqual({
    ok: true,
    data: { email: maintainer.email },
  })
  giveBackQuota(1, 1)
  expect(loggedMail.slice(before).map(({ to, subject }) => [to, subject])).toEqual([
    [maintainer.email, 'Bring a charger'],
  ])
  expect(jobsOf(event)).toBe('0')
})

test('a test email to a blocked address does not say that it was sent', async () => {
  const { id: event } = makeEvent()
  const blocked = await makePerson('maintainer')
  await logInWithApp(blocked)
  sql(
    `insert into private.email_suppressions (address, reason) values ('${blocked.email}', 'bounce')`,
  )
  try {
    expect(await sendTest({ event, ...letter })).toMatchObject({
      ok: false,
      message: expect.stringContaining('Your address is blocked'),
    })
  } finally {
    sql(`delete from private.email_suppressions where address = '${blocked.email}'`)
  }
})

test('saving says who has to hear about a new time or place, and nobody is told without asking', async () => {
  const { id } = makeEvent()
  makePlace(id)
  makePlace(id, { state: 'waiting' })
  makePlace(id, { state: 'cancelled' })
  const change = async (more: object) => {
    const { details, version, isPublished } = (await eventForStaff(id))!
    const answer = await saveDetails({
      ...details,
      id,
      version,
      wasPublished: isPublished,
      ...more,
    })
    if (!answer.ok) throw new Error(JSON.stringify(answer))
    return answer.data.toTell
  }
  const told = () =>
    sql(`select count(*) from private.jobs where kind = 'email.event_changed' and payload ->> 'registration'
      in (select id::text from public.registrations where event_id = ${id})`)
  expect(await change({ title: 'Another title' })).toBe(0)
  expect(await change({ place: 'Library' })).toBe(2)
  expect(await change({ starts: '00:01' })).toBe(2)
  expect(told()).toBe('0')
  expect(await tellChange({ id })).toEqual({ ok: true, data: { people: 2 } })
  expect(await tellChange({ id })).toEqual({ ok: true, data: { people: 0 } })
  await change({ title: 'A third title' })
  expect(await tellChange({ id })).toEqual({ ok: true, data: { people: 0 } })
  expect(told()).toBe('2')
  await change({ place: 'Hall B' })
  expect(await tellChange({ id })).toEqual({ ok: true, data: { people: 2 } })
  expect(told()).toBe('4')
  sql(`update public.events set state = 'draft' where id = ${id}`)
  expect(await change({ place: 'Hall' })).toBe(0)
  sql(`update public.events set state = 'published', starts_at = now() - interval '3 days',
    ends_at = now() - interval '2 days' where id = ${id}`)
  expect(await change({ place: 'Garden' })).toBe(0)
})
