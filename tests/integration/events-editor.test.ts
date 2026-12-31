import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import {
  cancelEvent,
  changeEvent,
  closeSignUp,
  copyEvent,
  saveDetails,
  saveRegistration,
  sendRestFromMailbox,
} from '@/features/events/actions'
import type { Details } from '@/features/events/schema'
import { eventForStaff, eventsForStaff, mailboxRest } from '@/features/events/staff'
import { tags } from '@/lib/cache'
import { publicDb } from '@/lib/db/public'
import { env } from '@/lib/env'
import { nepalDay } from '@/lib/time'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { makeEvent, makePlace, mine, removeMine } from '../support/registrations'
import { browser } from '../support/request'
import { tag } from '../support/sql'

const maintainer = await makePerson('maintainer')
beforeEach(async () => {
  await logInWithApp(maintainer)
  vi.mocked(updateTag).mockClear()
})
afterAll(() => {
  sql(`delete from public.redirects where from_path like '/events/${mine}-%'`)
  removeMine()
  removePeople()
})

const typed = (more: Partial<Details> = {}): Details => ({
  title: 'Made up event',
  slug: `${mine}-${tag()}`,
  date: '2030-02-14',
  starts: '10:00',
  ends: '13:00',
  place: 'Computer lab',
  kind: 'workshop',
  summary: 'Made up.',
  coverKey: 'website-color',
  coverId: '',
  blocks: '[{"type":"text","text":[{"text":"Hello"}]}]',
  schedule: [{ day: '0', time: '10:30', title: 'Start', details: '', isBreak: false }],
  ...more,
})

async function make(more: Partial<Details> = {}) {
  const answer = await saveDetails(typed(more))
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  return answer.data
}
const shown = async (slug: string) =>
  (await publicDb.from('events').select('title').eq('slug', slug)).data?.length === 1
const cleared = () => vi.mocked(updateTag).mock.calls.map(([name]) => name)

test('only maintainers and admins past the second step save, copy, close or delete an event', async () => {
  const { id } = await make()
  const saved = await eventForStaff(id)
  const people = [
    { who: null, problem: 'login' },
    { who: await makePerson(null), problem: 'not_allowed' },
    { who: await makePerson('writer'), problem: 'not_allowed' },
    { who: await makePerson('maintainer', 'disabled'), problem: 'not_allowed' },
    { who: await makePerson('admin'), problem: 'second_step' },
  ]
  for (const { who, problem } of people) {
    browser.cookies.clear()
    if (who) await (problem === 'second_step' ? logIn : logInWithApp)(who)
    for (const answer of [
      await saveDetails(typed()),
      await saveDetails({ ...typed(), id, version: 2 }),
      await saveRegistration({ id, version: 2, way: 'none' }),
      await changeEvent({ id, to: 'publish' }),
      await closeSignUp({ id, closed: true }),
      await copyEvent({ id, title: 'Copy', date: '2030-03-01' }),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
  }
  await logInWithApp(await makePerson('admin'))
  expect(await eventForStaff(id)).toEqual(saved)
  expect(await saveDetails({ ...typed(), id, version: saved!.version })).toMatchObject({ ok: true })
})

test('what was saved comes back in the form, and a draft is not public', async () => {
  const night = typed({ lastDay: '2030-02-15', starts: '18:00', ends: '08:00' })
  night.schedule = [
    { day: '0', time: '19:00', title: 'Teams', details: 'Four people', isBreak: false },
    { day: '1', time: '00:30', title: 'Noodles', details: '', isBreak: true },
  ]
  const { id, details } = await make(night)
  expect(details).toEqual(night)
  expect((await eventForStaff(id))?.details).toEqual(night)
  expect(await shown(night.slug)).toBe(false)
})

test('publishing shows the page, clears the right caches, and an old address leads to the new one', async () => {
  const event = typed()
  const { id, version } = await make(event)
  expect(await saveDetails({ ...event, id, version, publish: true })).toMatchObject({ ok: true })
  expect(await shown(event.slug)).toBe(true)

  vi.mocked(updateTag).mockClear()
  const slug = `${mine}-${tag()}`
  await saveDetails({ ...event, slug, id, version: version + 1, wasPublished: true })
  expect(cleared()).toEqual(
    expect.arrayContaining([
      tags.events(),
      tags.event(slug),
      tags.event(event.slug),
      tags.redirects(),
    ]),
  )
  expect(
    sql(`select to_path from public.redirects where from_path = '/events/${event.slug}'`),
  ).toBe(`/events/${slug}`)
  await changeEvent({ id, to: 'take-back' })
  expect(await shown(slug)).toBe(false)
})

test('the second of two people who save at once gets the version of the first, and saves nothing', async () => {
  const event = typed()
  const { id, version } = await make(event)
  expect(await saveDetails({ ...event, title: 'First', id, version })).toMatchObject({
    ok: true,
    data: { saved: true },
  })
  const late = await saveDetails({ ...event, title: 'Second', schedule: [], id, version })
  expect(late).toMatchObject({
    ok: true,
    data: { saved: false, version: version + 1, details: { ...event, title: 'First' } },
  })
  const answer = await saveDetails({ ...event, title: 'Second', id, version: version + 1 })
  expect(answer).toMatchObject({ data: { saved: true, details: { title: 'Second' } } })
})

test('a link that is taken is a mistake on that field', async () => {
  const { details } = await make()
  const answer = await saveDetails(typed({ slug: details.slug }))
  expect(answer).toMatchObject({
    ok: false,
    problem: 'invalid',
    fields: { slug: expect.any(String) },
  })
})

test('nobody can lose a seat by a lower limit, and sign-up never outlives the start', async () => {
  const { id } = makeEvent({ seats: 3 })
  for (let count = 0; count < 3; count++) makePlace(id)
  const save = async (more: object) => {
    const { version } = (await eventForStaff(id))!
    return saveRegistration({ id, version, way: 'form', waitingList: true, seats: '3', ...more })
  }
  expect(await save({ seats: '2' })).toMatchObject({
    problem: 'invalid',
    fields: { seats: '3 people have a seat already. Use 3 or more.' },
  })
  expect(await save({ closes: '2080-01-01T10:00' })).toMatchObject({
    fields: { closes: expect.any(String) },
  })
  expect(await save({ opens: '2080-01-01T10:00' })).toMatchObject({
    fields: { opens: expect.any(String) },
  })
  expect(await save({ seats: undefined })).toMatchObject({
    ok: true,
    data: { saved: true, registration: { seatLimit: null, waitingList: true } },
  })
})

test('visitors see a new limit and a closed sign-up at once', async () => {
  const { id, slug } = makeEvent()
  const { version } = (await eventForStaff(id))!
  const steps = [
    () => saveRegistration({ id, version, way: 'form', seats: '5', waitingList: false }),
    () => closeSignUp({ id, closed: true }),
  ]
  for (const step of steps) {
    vi.mocked(updateTag).mockClear()
    expect(await step()).toMatchObject({ ok: true })
    expect(cleared()).toEqual(
      expect.arrayContaining([tags.events(), tags.event(slug), tags.dristi()]),
    )
  }
})

test('"close now" works while somebody else is editing', async () => {
  const { id } = makeEvent()
  const { version } = (await eventForStaff(id))!
  await closeSignUp({ id, closed: true })
  expect((await eventForStaff(id))?.registration.closedByHand).toBe(true)
  const late = await saveRegistration({ id, version, way: 'none' })
  expect(late).toMatchObject({ ok: true, data: { saved: false } })
  await closeSignUp({ id, closed: false })
  expect((await eventForStaff(id))?.registration.closedByHand).toBe(false)
})

test('a copy is a draft on another day, with every time moved and nobody in it', async () => {
  const { id, slug } = makeEvent({
    seats: 7,
    waitingList: true,
    set: {
      starts_at: `'2030-02-14T04:15Z'`,
      ends_at: `'2030-02-14T07:15Z'`,
      opens_at: `'2030-02-01T04:15Z'`,
      closes_at: `'2030-02-13T04:15Z'`,
      closed_by_hand: 'true',
    },
  })
  makePlace(id)
  sql(
    `insert into public.event_schedule (event_id, starts_at, title) values (${id}, '2030-02-14T05:15Z', 'Start')`,
  )
  const title = slug
  const copies = [
    await copyEvent({ id, title, date: '2030-02-21' }),
    await copyEvent({ id, title, date: '2030-02-21' }),
  ]
  const [first, second] = await Promise.all(
    copies.map((copy) => eventForStaff(copy.ok ? copy.data.id : 0)),
  )
  expect([first?.slug, second?.slug]).toEqual([`${slug}-2`, `${slug}-3`])
  expect(first).toMatchObject({
    isPublished: false,
    details: { date: '2030-02-21', starts: '10:00', schedule: [{ time: '11:00', title: 'Start' }] },
    registration: {
      opensAt: '2030-02-08T04:15:00+00:00',
      closesAt: '2030-02-20T04:15:00+00:00',
      seatLimit: 7,
      seatsTaken: 0,
      closedByHand: false,
    },
  })
})

test('copies made at the same moment all work, and none gets a number as its link', async () => {
  const { id, slug } = makeEvent()
  const copy = (title: string) => copyEvent({ id, title, date: '2030-02-21' })
  const copies = await Promise.all([copy(slug), copy(slug), copy(slug), copy(slug), copy('2027')])
  const slugs = await Promise.all(
    copies.map(async (answer) => answer.ok && (await eventForStaff(answer.data.id))?.slug),
  )
  expect(slugs.toSorted()).toEqual([2, 3, 4, 5, 6].map((count) => `${slug}-${count}`))
})

test('a Google Form stays with its day', async () => {
  const form = 'https://forms.gle/made-up'
  const { id, slug } = makeEvent({
    set: { registration: `'google'`, google_form_url: `'${form}'` },
  })
  const copy = await copyEvent({ id, title: slug, date: '2030-02-21' })
  const made = await eventForStaff(copy.ok ? copy.data.id : 0)
  expect(made?.registration).toMatchObject({ way: 'none', googleFormUrl: null })
})

test('the sign-up times move with the event, but not what is over, and nothing closes at once', async () => {
  const days = (count: number) => new Date(Date.now() + count * 86_400_000)
  const day = (count: number) => nepalDay(days(count).getTime())
  const event = async (opens: number, closes: number) => {
    const { id } = await make({ date: day(20) })
    sql(`update public.events set opens_at = '${days(opens).toISOString()}',
      closes_at = '${days(closes).toISOString()}' where id = ${id}`)
    const { version, details } = (await eventForStaff(id))!
    return async (to: number) => {
      const answer = await saveDetails({ ...details, id, version, date: day(to) })
      if (!answer.ok) throw new Error(answer.message)
      const { registration } = (await eventForStaff(id))!
      const far = (at: string | null) =>
        at && Math.round((Date.parse(at) - Date.now()) / 86_400_000)
      return [far(registration.opensAt), far(registration.closesAt), answer.data.signUpMoved]
    }
  }
  expect(await (await event(5, 18))(27)).toEqual([12, 25, true])
  expect(await (await event(-5, 18))(27)).toEqual([-5, 25, true])
  expect(await (await event(-5, -1))(27)).toEqual([-5, -1, false])
  expect(await (await event(5, 18))(20)).toEqual([5, 18, false])
  // Ten days earlier: it should be open already, and closing has no better day than before.
  expect(await (await event(5, 8))(10)).toEqual([null, 8, true])
})

test('a save from a form that says "draft" never reaches a published event, and the other way round', async () => {
  const { id, version, details } = await make()
  const save = async (title: string, more: object) =>
    saveDetails({ ...details, title, id, version: (await eventForStaff(id))!.version, ...more })
  const title = async () => (await eventForStaff(id))!.title
  expect(await changeEvent({ id, to: 'publish' })).toMatchObject({ ok: true })
  // The form sends an old version once more with the new number, so the number alone stops nothing.
  expect(await saveDetails({ ...details, title: 'Half', id, version })).toMatchObject({
    problem: 'refused',
  })
  expect(await save('Half', { wasPublished: false })).toMatchObject({ problem: 'refused' })
  expect(await title()).toBe(details.title)
  expect(await save('Ready', { wasPublished: true })).toMatchObject({ ok: true })
  expect(await save('Published twice', { publish: true })).toMatchObject({ ok: true })
  expect(await changeEvent({ id, to: 'take-back' })).toMatchObject({ ok: true })
  expect(await save('Late', { wasPublished: true })).toMatchObject({ problem: 'refused' })
  expect(await title()).toBe('Published twice')
})

test('the lists show each event where it belongs, and the trash gives it back as a draft', async () => {
  const [coming, past] = [
    makeEvent(),
    makeEvent({
      set: { starts_at: `now() - interval '2 days'`, ends_at: `now() - interval '1 day'` },
    }),
  ]
  const draft = await make()
  const inList = async (id: number) => {
    const found = []
    for (const list of ['all', 'coming', 'draft', 'past', 'trash'] as const) {
      // Others use this database too, so look through every page.
      for (let page = 1, pages = 1; page <= pages; page++) {
        const answer = await eventsForStaff(list, page, Date.now())
        pages = answer.pages
        if (answer.rows.some((row) => row.id === id)) found.push(list)
      }
    }
    return found
  }
  expect(await inList(coming.id)).toEqual(['all', 'coming'])
  expect(await inList(past.id)).toEqual(['all', 'past'])
  expect(await changeEvent({ id: coming.id, to: 'bring-back' })).toMatchObject({
    problem: 'refused',
  })
  expect(await inList(coming.id)).toEqual(['all', 'coming'])
  expect(await inList(draft.id)).toEqual(['all', 'draft'])
  expect(await changeEvent({ id: coming.id, to: 'delete' })).toMatchObject({ ok: true })
  expect(await inList(coming.id)).toEqual(['trash'])
  expect(await shown(coming.slug)).toBe(false)
  expect(await eventForStaff(coming.id)).toBeNull()
  expect(await changeEvent({ id: coming.id, to: 'publish' })).toMatchObject({ problem: 'refused' })
  expect(await changeEvent({ id: coming.id, to: 'bring-back' })).toMatchObject({ ok: true })
  expect(await inList(coming.id)).toEqual(['all', 'draft'])
  expect((await eventsForStaff('coming', 999, Date.now())).rows).toEqual([])
})

test('a cancelled event tells everybody once, with a reason, and stays on the website', async () => {
  const { id, slug } = makeEvent()
  makePlace(id)
  makePlace(id, { state: 'waiting' })
  expect(await cancelEvent({ id, reason: '  ' })).toMatchObject({ problem: 'invalid' })
  const reason = 'The hall is flooded.'
  expect(await cancelEvent({ id, reason })).toEqual({ ok: true, data: { people: 2 } })
  expect(cleared()).toContain(tags.event(slug))
  expect(await cancelEvent({ id, reason })).toEqual({ ok: true, data: { people: 0 } })
  expect(await eventForStaff(id)).toMatchObject({ isCancelled: true, isPublished: true })
  expect(await shown(slug)).toBe(true)
  const over = makeEvent({ set: { starts_at: `now() - interval '1 hour'` } })
  expect(await cancelEvent({ id: over.id, reason })).toMatchObject({
    message: 'This event has already started.',
  })
  await logIn(await makePerson('writer'))
  expect(await cancelEvent({ id: makeEvent().id, reason })).toMatchObject({ ok: false })
})

test('the rest of an event goes out with Gmail after a press, and never without its settings', async () => {
  const { id } = makeEvent()
  const { id: registration } = makePlace(id)
  const key = `${mine}/${tag()}`
  // Tomorrow, so no worker takes it before the press.
  sql(`select private.enqueue('email.seat', '${key}', '{"registration": ${registration}}', 4)`)
  sql(`update private.jobs set waits_for_quota = true, run_at = now() + interval '1 day'
    where idempotency_key = '${key}'`)
  const { GMAIL_USER, GMAIL_APP_PASSWORD, OUTLOOK_USER } = env
  try {
    Object.assign(env, {
      GMAIL_USER: undefined,
      GMAIL_APP_PASSWORD: undefined,
      OUTLOOK_USER: undefined,
    })
    expect(await mailboxRest(id)).toBeNull()
    expect(await sendRestFromMailbox({ id })).toMatchObject({ problem: 'refused' })
    Object.assign(env, { GMAIL_USER: 'club@example.com', GMAIL_APP_PASSWORD: 'made up' })
    expect(await mailboxRest(id)).toMatchObject({ waiting: 1, program: 'Gmail' })
    Object.assign(env, { GMAIL_USER: undefined, OUTLOOK_USER: 'club@example.com' })
    expect(await mailboxRest(id)).toMatchObject({ waiting: 1, program: 'Outlook' })
    expect(await sendRestFromMailbox({ id })).toEqual({ ok: true, data: { emails: 1 } })
    expect(sql(`select way from private.jobs where idempotency_key = '${key}'`)).toBe('gmail')
    expect(await sendRestFromMailbox({ id })).toEqual({ ok: true, data: { emails: 0 } })
  } finally {
    Object.assign(env, { GMAIL_USER, GMAIL_APP_PASSWORD, OUTLOOK_USER })
  }
})
