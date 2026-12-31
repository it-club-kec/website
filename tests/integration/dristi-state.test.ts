import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { currentFestival, dristiNow, firstBoard } from '@/features/dristi/queries'
import { saveState } from '@/features/dristi/state-actions'
import { StateBox } from '@/features/dristi/state-box'
import { eventBySlug, publishedEvents } from '@/features/events/queries'
import { tags } from '@/lib/cache'
import { publicDb } from '@/lib/db/public'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { makeEvent, removeMine } from '../support/registrations'
import { browser } from '../support/request'

const maintainer = await makePerson('maintainer')
beforeEach(async () => {
  await logInWithApp(maintainer)
  vi.mocked(updateTag).mockClear()
})
afterAll(() => {
  removeMine()
  removePeople()
})

/** A draft, so it never becomes the festival that everyone sees on /dristi. */
const makeDraft = (kind = 'festival') =>
  makeEvent({ set: { kind: `'${kind}'`, state: `'draft'` } }).id
const saved = (festival: number) =>
  sql(`select edition, countdown_to at time zone 'UTC', countdown_words, after_words, details_shown,
    opened_at is not null, version from public.festival_settings where festival_id = ${festival}`)
const nextVersion = () => Number(sql('select version from public.dristi_next'))
type Values = Parameters<typeof saveState>[0]
/** A countdown, unless `more` says something else. */
const values = (festival: number, more = {}) =>
  ({
    ...{ state: 'countdown', festival, version: null, nextVersion: nextVersion(), edition: '5.0' },
    ...{ own: false, details: true, after: 'Dristi is on' },
    ...more,
  }) as Values
const own = { own: true, to: '2030-01-02T05:45', words: 'Doors open in' }
const on = (festival: number, more = {}) =>
  ({
    ...{ state: 'on', festival, version: null, nextVersion: nextVersion(), edition: '5.0' },
    ...{ after: 'Dristi is on', ...more },
  }) as Values
const unsure = (more = {}) =>
  ({
    ...{ state: 'unsure', nextVersion: nextVersion(), edition: ' 9.9 ' },
    ...{ line: 'Made up.', ...more },
  }) as Values

/** Its name also keeps this file away from the others, which need an open Dristi. See vitest.config.ts. */
const giveBackDristi = () =>
  sql(`update public.dristi_next set shown = false, edition = '', line = ''`)

test('only a maintainer or an admin past the second step says what visitors see', async () => {
  const festival = makeDraft()
  const callers = [
    { who: null, problem: 'login' },
    { who: await makePerson('writer'), problem: 'not_allowed' },
    { who: await makePerson('maintainer', 'disabled'), problem: 'not_allowed' },
    { who: await makePerson('admin'), problem: 'second_step' },
  ]
  for (const { who, problem } of callers) {
    browser.cookies.clear()
    if (who) await (problem === 'second_step' ? logIn : logInWithApp)(who)
    expect(await saveState(values(festival))).toMatchObject({ problem })
    expect(await saveState(unsure())).toMatchObject({ problem })
  }
  expect(saved(festival)).toBe('')
  await logInWithApp(await makePerson('admin'))
  expect(await saveState(values(festival))).toMatchObject({ ok: true })
  expect(saved(festival)).toBe('5.0|||Dristi is on|t|f|1')
  expect(updateTag).toHaveBeenCalledWith(tags.dristi())
  expect(updateTag).toHaveBeenCalledWith(tags.opening())
})

test('a chosen time is saved from Nepal time, and "on" takes it away again', async () => {
  const festival = makeDraft()
  expect(await saveState(values(festival, { ...own, details: false }))).toMatchObject({ ok: true })
  expect(saved(festival)).toBe('5.0|2030-01-02 00:00:00|Doors open in|Dristi is on|f|f|1')
  expect(await saveState(on(festival, { version: 1 }))).toMatchObject({ data: { version: 2 } })
  expect(saved(festival)).toBe('5.0|||Dristi is on|t|t|2')
  expect(await saveState(values(festival, { version: 2, edition: '' }))).toMatchObject({ ok: true })
  expect(saved(festival)).toBe('|||Dristi is on|t|f|3')
})

test('two people do not overwrite each other, the first time and later', async () => {
  const festival = makeDraft()
  const both = await Promise.all(
    ['5.0', '5.1'].map((edition) => saveState(values(festival, { edition }))),
  )
  expect(both.filter(({ ok }) => ok)).toHaveLength(1)
  expect(both.find(({ ok }) => !ok)).toMatchObject({ problem: 'changed' })
  expect(await saveState(values(festival, { version: 1, edition: '6.0' }))).toMatchObject({
    ok: true,
  })
  vi.mocked(updateTag).mockClear()
  expect(await saveState(values(festival, { version: 1, edition: '7.0' }))).toMatchObject({
    problem: 'changed',
  })
  const old = nextVersion() - 1
  expect(await saveState(values(festival, { version: 2, nextVersion: old }))).toMatchObject({
    problem: 'changed',
  })
  expect(saved(festival)).toMatch(/^6\.0\|/)
  expect(updateTag).not.toHaveBeenCalled()
})

test('another kind of event has no state, and wrong words stand at their field', async () => {
  expect(await saveState(values(makeDraft('talk')))).toMatchObject({ problem: 'refused' })
  expect(await saveState(on(999_999_999))).toMatchObject({ problem: 'refused' })
  const wrong = values(makeDraft(), { edition: '<b>', after: '' })
  expect(await saveState(wrong)).toMatchObject({
    problem: 'invalid',
    fields: { edition: expect.any(String), after: expect.any(String) },
  })
})

test('the form starts from what is saved, for a draft too, and only for a festival', async () => {
  const festival = makeDraft()
  const ctf = makeEvent({ seats: 9, set: { kind: `'ctf'`, closes_at: "now() + interval '1 day'" } })
  const hidden = makeEvent({ set: { kind: `'games'`, state: `'draft'` } })
  sql(`insert into public.festival_events (festival_id, event_id, arena)
    values (${festival}, ${ctf.id}, 'ctf'), (${festival}, ${hidden.id}, 'games')`)
  const load = async (id?: number) => (await StateBox({ festival: id })).props
  expect(await load(festival)).toMatchObject({
    isOther: true,
    festival: {
      ...{ id: festival, version: null, edition: '', countdown: { isOn: true, to: null } },
      ...{ isPublished: false, detailsShown: true, openedAt: null },
      arenas: [{ arena: 'ctf', registration: { way: 'form', seatLimit: 9, seatsTaken: 0 } }],
    },
  })
  await saveState(values(festival, { details: false }))
  expect((await load(festival)).festival).toMatchObject({
    ...{ version: 1, edition: '5.0', detailsShown: false },
  })
  expect((await load(ctf.id)).festival).toBeNull()
  expect(await load()).toMatchObject({ festival: null, next: { shown: false } })
})

test('what is saved reaches the page', async () => {
  // Published, so visitors may read it. Without an event of its own it never becomes the one on /dristi.
  const { id } = makeEvent({ set: { kind: "'festival'" } })
  const isShown = () =>
    vi.spyOn(publicDb, 'rpc').mockResolvedValueOnce({ data: id, error: null } as never)
  expect(await saveState(values(id, { ...own, after: 'Come in', edition: '7.5' }))).toMatchObject({
    ok: true,
    data: { version: 1 },
  })
  isShown()
  expect(await currentFestival()).toMatchObject({
    ...{ name: 'Dristi 7.5', event: { id }, isSecret: false },
    countdown: { isOn: true, to: '2030-01-02T00:00:00+00:00', words: 'Doors open in' },
  })
  vi.restoreAllMocks()
})

test('a save that breaks off says so, and shows nobody anything new', async () => {
  const festival = makeDraft()
  const send = globalThis.fetch
  vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) =>
    String(input instanceof Request ? input.url : input).includes('/dristi_state_set')
      ? Promise.reject(new TypeError('fetch failed'))
      : send(input, init),
  )
  vi.spyOn(console, 'error').mockImplementation(() => {})
  expect(await saveState(values(festival))).toMatchObject({ ok: false, problem: 'failed' })
  vi.restoreAllMocks()
  expect(saved(festival)).toBe('')
  expect(updateTag).not.toHaveBeenCalled()
  expect(await saveState(values(festival))).toMatchObject({ ok: true })
})

test('without a date the page names the next Dristi and hides the planned one', async () => {
  try {
    const version = nextVersion()
    expect(await saveState(unsure())).toEqual({
      ...{ ok: true, data: { nextVersion: version + 1, version: null } },
    })
    expect(await saveState(unsure({ nextVersion: version }))).toMatchObject({ problem: 'changed' })
    expect(await dristiNow()).toEqual({
      festival: null,
      coming: { name: 'Dristi 9.9', line: 'Made up.' },
    })
    expect(await saveState(unsure({ edition: '<b>' }))).toMatchObject({
      fields: { edition: expect.any(String) },
    })
  } finally {
    giveBackDristi()
  }
  expect(await dristiNow()).toMatchObject({ festival: { name: 'Dristi 4.0' }, coming: null })
})

test('with nothing planned the page still tells what Dristi is', async () => {
  vi.spyOn(publicDb, 'rpc').mockResolvedValueOnce({ data: null, error: null } as never)
  expect(await dristiNow()).toMatchObject({
    festival: null,
    coming: { name: 'Dristi' },
  })
  vi.restoreAllMocks()
})

/** The real festival with other settings. It has none of its own in the made-up data. */
async function withSettings(columns: string, row: string, look: () => Promise<void>) {
  const id = (await currentFestival())!.event.id
  const before = sql(`select count(*) from public.festival_settings where festival_id = ${id}`)
  expect(before).toBe('0')
  try {
    sql(`insert into public.festival_settings (festival_id, edition, ${columns})
      values (${id}, '4.0', ${row})`)
    await look()
  } finally {
    sql(`delete from public.festival_settings where festival_id = ${id}`)
  }
}

test('while the page counts to a later time, events with earlier dates wait and show no plan', async () => {
  const real = await currentFestival()
  const to = new Date(Date.parse(real!.event.endsAt) + 3_600_000).toISOString()
  await withSettings('countdown_to, countdown_words', `'${to}', 'Doors open in'`, async () => {
    const { festival } = await dristiNow()
    expect(festival?.arenas.map(({ isHeld, schedule }) => ({ isHeld, schedule }))).toEqual(
      real!.arenas.map(() => ({ isHeld: true, schedule: [] })),
    )
    expect(Date.parse(festival!.event.startsAt)).toBe(Date.parse(to))
  })
})

test('a secret countdown says when it opens, and no page knows its events', async () => {
  const real = await currentFestival()
  const slugs = [real!.event, ...real!.arenas].map(({ slug }) => slug)
  const to = '2090-01-02T00:00:00.000Z'
  await withSettings(
    'countdown_to, countdown_words, details_shown',
    `'${to}', 'Doors open in', false`,
    async () => {
      const { festival, coming } = await dristiNow()
      expect(festival).toMatchObject({
        isSecret: true,
        arenas: [],
        countdown: { to: expect.any(String) },
      })
      expect(coming).toBeNull()
      expect(Date.parse(festival!.event.startsAt)).toBe(Date.parse(to))
      const listed = (await publishedEvents()).map(({ slug }) => slug)
      expect(slugs.filter((slug) => listed.includes(slug))).toEqual([])
      expect((await firstBoard('overview')).ctf).toEqual([])
    },
  )
})

test('when staff say that it is on, it is on before its own date', async () => {
  const real = await currentFestival()
  const { id } = real!.event
  const [from, until] = sql(`select starts_at, ends_at from public.events where id = ${id}`).split(
    '|',
  )
  try {
    sql(`update public.events set starts_at = now() + interval '5 days',
      ends_at = greatest(ends_at, now() + interval '9 days') where id = ${id}`)
    expect((await dristiNow()).festival!.arenas.every(({ isHeld }) => isHeld)).toBe(true)
    expect(await saveState(on(id))).toMatchObject({ ok: true })
    const { festival } = await dristiNow()
    expect(Date.parse(festival!.event.startsAt)).toBeLessThanOrEqual(Date.now() + 1000)
    expect(festival!.isSecret).toBe(false)
  } finally {
    sql(`delete from public.festival_settings where festival_id = ${id}`)
    sql(`update public.events set starts_at = '${from}', ends_at = '${until}' where id = ${id}`)
  }
})

test('an event of a festival that has not started is not on anywhere, also when only its own date came', async () => {
  const real = await currentFestival()
  const id = real!.event.id
  const { slug } = real!.arenas[0]!
  const [from, until] = sql(`select starts_at, ends_at from public.events where id = ${id}`).split(
    '|',
  )
  try {
    sql(`update public.events set starts_at = now() + interval '5 days',
      ends_at = greatest(ends_at, now() + interval '9 days') where id = ${id}`)
    const starts = Date.parse((await eventBySlug(real!.event.slug))!.startsAt)
    for (const one of [
      await eventBySlug(slug),
      (await publishedEvents()).find((event) => event.slug === slug),
      (await dristiNow()).festival!.arenas.find((event) => event.slug === slug),
    ]) {
      expect(Date.parse(one!.startsAt)).toBeGreaterThanOrEqual(starts)
      expect(Date.parse(one!.endsAt)).toBeGreaterThan(Date.parse(one!.startsAt))
    }

    sql('update public.dristi_next set shown = true')
    expect(await eventBySlug(slug)).toMatchObject({ hasNoDate: true })
    expect((await publishedEvents()).map((event) => event.slug)).not.toContain(slug)
  } finally {
    giveBackDristi()
    sql(`update public.events set starts_at = '${from}', ends_at = '${until}' where id = ${id}`)
  }
})
