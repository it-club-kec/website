import { browser } from '../support/request'
import { randomBytes, randomUUID } from 'node:crypto'
import { updateTag } from 'next/cache'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { askToJoin, leaveJoiningList, waitForJoining } from '@/features/joining/actions'
import { sendMessage } from '@/features/messages/actions'
import {
  cancelRegistration,
  chooseReminders,
  placeOfLink,
  registerForEvent,
} from '@/features/registration/actions'
import { tags } from '@/lib/cache'
import { adminDb } from '@/lib/db/admin'
import { linkValues } from '@/lib/link-values'
import { leaveJoiningListLink, linkCode } from '@/lib/links'
import { sql } from '../support/people'
import { openManyConnections } from '../support/server'
import { address, makeEvent, mine, removeMine } from '../support/registrations'

const printed: string[] = []
/** Another visitor for every call, so only the tests about limits meet a limit. */
const newVisitor = () => {
  browser.address = `2001:db8:${randomBytes(12).toString('hex').match(/.{4}/g)?.join(':')}`
}

beforeAll(() => {
  openManyConnections()
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation((...words) => void printed.push(words.join(' ')))
  }
})
beforeEach(() => {
  newVisitor()
  vi.mocked(updateTag).mockClear()
})
afterAll(removeMine)

const form = (event: string, more: object = {}) => ({
  requestId: randomUUID(),
  event,
  name: 'Test Person',
  email: address(),
  ...more,
})

async function register(event: string, more: object = {}) {
  newVisitor()
  const answer = await registerForEvent(form(event, more))
  // The log says why. "no answer" means that this computer needed more than 8 seconds for one question.
  if (!answer.ok) throw new Error(`${answer.problem}: ${answer.message} ${printed.at(-1) ?? ''}`)
  return answer.data
}
const valuesOf = (answer: Awaited<ReturnType<typeof register>>) => {
  if (!('cancelLink' in answer)) throw new Error(`No link: ${answer.result}`)
  return linkValues(new URL(answer.cancelLink).hash)
}
const places = (event: number) =>
  sql(
    `select string_agg(state, ',' order by id) from public.registrations where event_id = ${event}`,
  )
const taken = (event: number) =>
  Number(sql(`select taken from public.event_seats where event_id = ${event}`))
const queued = (kind: string, event: number) =>
  sql(`select r.email from private.jobs j join public.registrations r
    on j.payload ->> 'registration' = r.id::text
    where j.kind = '${kind}' and r.event_id = ${event} order by j.id`)
const refreshed = () => vi.mocked(updateTag).mock.calls.map(([name]) => name)

test('200 people at once for 30 seats: 30 seats, and the rest wait in order', async () => {
  const { id, slug } = makeEvent({ seats: 30, waitingList: true })
  const answers = await Promise.all(Array.from({ length: 200 }, () => register(slug)))
  const waiting = answers.flatMap((a) => (a.result === 'waiting' ? [{ ...valuesOf(a), ...a }] : []))
  expect(answers.filter(({ result }) => result === 'seat')).toHaveLength(30)
  expect(waiting).toHaveLength(170)
  expect(taken(id)).toBe(30)
  expect(places(id)).toBe([...Array(30).fill('seat'), ...Array(170).fill('waiting')].join(','))

  const inLine = sql(`select public_id from public.registrations
    where event_id = ${id} and state = 'waiting' order by id`).split('\n')
  for (const { id: person, place } of waiting) {
    expect(place).toBe(inLine.indexOf(person) + 1)
  }
  expect(queued('email.seat', id).split('\n')).toHaveLength(30)
  expect(queued('email.waiting', id).split('\n')).toHaveLength(170)
}, 40_000)

describe('signing up', () => {
  test('works without any email being sent, and gives the private link at once', async () => {
    const { slug } = makeEvent()
    const answer = await register(slug)
    expect(answer.result).toBe('seat')
    const { id, version, code } = valuesOf(answer)
    expect(code).toBe(linkCode('cancel-seat', { id, version }))
  })

  test('twice from one form is one place, with the same answer', async () => {
    const { id, slug } = makeEvent({ seats: 5 })
    const same = form(slug)
    const [first, second] = await Promise.all([registerForEvent(same), registerForEvent(same)])
    expect(first).toEqual(second)
    expect(first).toMatchObject({ ok: true, data: { result: 'seat' } })
    expect(taken(id)).toBe(1)
    expect(queued('email.seat', id)).toBe(same.email)
  })

  test('with an email that is on the list already tells nothing about that person', async () => {
    const { id, slug } = makeEvent({ seats: 1, waitingList: true })
    const [seat, waiting] = [address(), address()]
    await register(slug, { email: seat })
    await register(slug, { email: waiting })
    for (const email of [seat, waiting, seat.toUpperCase()]) {
      expect(await register(slug, { email, name: 'Someone Else' })).toEqual({ result: 'already' })
    }
    expect(places(id)).toBe('seat,waiting')
  })

  test.each([
    ['closed', { closes_at: `now() - interval '1 second'` }, 1, 'closed'],
    ['closed by hand', { closed_by_hand: 'true' }, 1, 'closed'],
    ['over', { starts_at: `now() - interval '1 minute'` }, 1, 'closed'],
    ['not open yet', { opens_at: `now() + interval '1 hour'` }, 5, 'not_open'],
    ['full', {}, 1, 'full'],
  ])('tells nobody who is on the list of an event that is %s', async (_, set, seats, result) => {
    const { id, slug } = makeEvent({ seats })
    const email = address()
    await register(slug, { email })
    for (const [column, value] of Object.entries(set)) {
      sql(`update public.events set ${column} = ${value} where id = ${id}`)
    }
    expect(await register(slug, { email })).toEqual({ result })
    expect(await register(slug)).toEqual({ result })
  })

  test('somebody else cannot use the request ID of another form', async () => {
    const { slug } = makeEvent()
    const requestId = randomUUID()
    await register(slug, { requestId })
    const answer = await registerForEvent(form(slug, { requestId }))
    expect(answer).toMatchObject({ ok: false, problem: 'refused' })
    expect(JSON.stringify(answer)).not.toContain('cancel-seat')
  })

  test.each([
    ['not open yet', { opens_at: `now() + interval '1 hour'` }, 'not_open'],
    ['open since a minute', { opens_at: `now() - interval '1 minute'` }, 'seat'],
    ['past its closing time', { closes_at: `now() - interval '1 second'` }, 'closed'],
    ['closed by hand', { closed_by_hand: 'true' }, 'closed'],
    ['without a form', { registration: `'none'` }, 'closed'],
    ['begun', { starts_at: `now() - interval '1 minute'` }, 'closed'],
  ])('for an event that is %s', async (_, set, result) => {
    const { id, slug } = makeEvent({ set })
    expect((await register(slug)).result).toBe(result)
    expect(taken(id)).toBe(result === 'seat' ? 1 : 0)
  })

  test('for a hidden, deleted or unknown event gives the same answer', async () => {
    const events = [
      makeEvent({ set: { state: `'draft'` } }).slug,
      makeEvent({ set: { deleted_at: 'now()' } }).slug,
      `${mine}-nothing`,
    ]
    const answers = await Promise.all(events.map((slug) => registerForEvent(form(slug))))
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1)
    expect(answers[0]).toMatchObject({ ok: false, problem: 'refused' })
  })

  test('is closed everywhere when staff switch it off', () => {
    const { slug } = makeEvent()
    const answer = sql(`begin; update public.site_settings set registration_on = false where id = 1;
      select public.take_seat('${randomUUID()}', '${slug}', 'Test Person', '${address()}');
      rollback`)
    expect(JSON.parse(answer)).toEqual({ result: 'closed' })
  })

  test('full without a waiting list', async () => {
    const { id, slug } = makeEvent({ seats: 1 })
    expect((await register(slug)).result).toBe('seat')
    vi.mocked(updateTag).mockClear()
    expect(await register(slug)).toEqual({ result: 'full' })
    expect(places(id)).toBe('seat')
    // This visitor saw an old page, so the next one must not.
    expect(refreshed()).toEqual([tags.event(slug), tags.events()])
  })

  test('refreshes the pages only when the last seat goes', async () => {
    const { slug } = makeEvent({ seats: 2 })
    await register(slug)
    expect(refreshed()).toEqual([])
    await register(slug)
    expect(refreshed()).toEqual([tags.event(slug), tags.events()])
  })

  test('marks wrong fields, and refuses fields that nobody asked for', async () => {
    const { id, slug } = makeEvent()
    const answer = await registerForEvent(form(slug, { name: ' ', email: 'asha@' }))
    expect(answer).toMatchObject({ ok: false, problem: 'invalid' })
    expect(Object.keys((!answer.ok && answer.fields) || {})).toEqual(['name', 'email'])
    const extra = await registerForEvent(form(slug, { state: 'seat' }))
    expect(extra).toMatchObject({ ok: false, problem: 'invalid' })
    expect(places(id)).toBe('')
  })
})

describe('giving up a place', () => {
  test('gives the seat to the next person and queues their email', async () => {
    const { id, slug } = makeEvent({ seats: 1, waitingList: true })
    const [next, last] = [address(), address()]
    const first = await register(slug)
    await register(slug, { email: next })
    const third = await register(slug, { email: last })
    vi.mocked(updateTag).mockClear()

    const answer = await cancelRegistration(valuesOf(first))
    expect(answer).toEqual({
      ok: true,
      data: { result: 'cancelled', event: { slug, title: 'Made up event' } },
    })
    expect(places(id)).toBe('cancelled,seat,waiting')
    expect(taken(id)).toBe(1)
    expect(queued('email.free_seat', id)).toBe(next)
    expect(refreshed()).toEqual([tags.event(slug), tags.events()])
    const now = await adminDb.rpc('registration_look', { p_public_id: valuesOf(third).id })
    expect(now.data).toMatchObject({ state: 'waiting', place: 1 })
  })

  test('twice moves only one seat, and a later press says so', async () => {
    const { id, slug } = makeEvent({ seats: 1, waitingList: true })
    const mineToGive = valuesOf(await register(slug))
    await register(slug)
    await register(slug)
    const answers = await Promise.all([1, 2, 3].map(() => cancelRegistration(mineToGive)))
    const results = answers.map((answer) => answer.ok && answer.data.result)
    expect(results.sort()).toEqual(['already', 'already', 'cancelled'])
    expect(places(id)).toBe('cancelled,seat,waiting')
    expect(await cancelRegistration(mineToGive)).toMatchObject({ data: { result: 'already' } })
    expect(places(id)).toBe('cancelled,seat,waiting')
    expect(taken(id)).toBe(1)
  })

  test('is too late once the event has started', async () => {
    const { id, slug } = makeEvent({ seats: 1, waitingList: true })
    const seat = valuesOf(await register(slug))
    const waiting = valuesOf(await register(slug))
    sql(`update public.events set starts_at = now() - interval '1 second' where id = ${id}`)
    vi.mocked(updateTag).mockClear()
    for (const link of [seat, waiting]) {
      expect(await cancelRegistration(link)).toEqual({
        ok: true,
        data: { result: 'started', event: { slug, title: 'Made up event' } },
      })
    }
    expect(places(id)).toBe('seat,waiting')
    expect(refreshed()).toEqual([])
  })

  test('20 at once give 20 waiting people a seat each', async () => {
    const { id, slug } = makeEvent({ seats: 20, waitingList: true })
    const seats = await Promise.all(Array.from({ length: 20 }, () => register(slug)))
    await Promise.all(Array.from({ length: 25 }, () => register(slug)))
    await Promise.all(seats.map((seat) => cancelRegistration(valuesOf(seat))))
    expect(taken(id)).toBe(20)
    expect(places(id)).toBe(
      [...Array(20).fill('cancelled'), ...Array(20).fill('seat'), ...Array(5).fill('waiting')].join(
        ',',
      ),
    )
    expect(new Set(queued('email.free_seat', id).split('\n')).size).toBe(20)
  }, 30_000)

  test('a right code opens the event and the ticket, and that changes nothing', async () => {
    const { id, slug } = makeEvent()
    const [me, other] = [valuesOf(await register(slug)), valuesOf(await register(slug))]
    expect(await placeOfLink(me)).toEqual({
      ok: true,
      data: {
        event: { slug, title: 'Made up event' },
        state: 'seat',
        ticket: { size: expect.any(Number), path: expect.stringMatching(/^M/) },
        isCancelled: false,
        reminders: { left: ['3d', '1d', '3h'], chosen: ['1d'] },
      },
    })
    expect(await placeOfLink({ ...me, code: other.code })).toMatchObject({ problem: 'refused' })
    expect(await placeOfLink({ ...me, id: other.id })).toMatchObject({ problem: 'refused' })
    expect(places(id)).toBe('seat,seat')
    sql(`update public.registrations set state = 'waiting' where public_id = '${me.id}'`)
    expect(await placeOfLink(me)).toMatchObject({ data: { state: 'waiting', ticket: null } })
  })

  test('reminders are chosen at sign-up and changed with the private link', async () => {
    const { slug } = makeEvent()
    const me = valuesOf(await register(slug, { reminders: ['3d', '3h', '3h'] }))
    const other = valuesOf(await register(slug))
    const chosen = async () => {
      const answer = await placeOfLink(me)
      return answer.ok && answer.data.reminders.chosen
    }
    expect(await chosen()).toEqual(['3d', '3h'])
    expect(await chooseReminders({ ...me, reminders: [] })).toEqual({ ok: true, data: [] })
    expect(await chosen()).toEqual([])
    const wrong = { ...me, code: other.code, reminders: ['1d' as const] }
    expect(await chooseReminders(wrong)).toMatchObject({ problem: 'refused' })
    const odd = { ...me, reminders: ['5d'] } as unknown as typeof wrong
    expect(await chooseReminders(odd)).toMatchObject({ problem: 'invalid' })
    await cancelRegistration(me)
    expect(await chooseReminders({ ...me, reminders: ['1d'] })).toMatchObject({
      problem: 'refused',
    })
    expect(await chosen()).toEqual([])
  })

  test('is refused with a wrong code, an old one, or the one of another person', async () => {
    const { id, slug } = makeEvent()
    const [me, other] = [valuesOf(await register(slug)), valuesOf(await register(slug))]
    const refused = async (link: { id: string; version: number; code: string }) => {
      const answer = await cancelRegistration(link)
      expect(answer).toMatchObject({ ok: false, problem: 'refused' })
      return answer
    }
    const answers = [
      await refused({ ...me, code: other.code }),
      await refused({ ...me, id: other.id }),
      await refused({ ...me, version: 2 }),
      await refused({ ...me, code: linkCode('leave-joining-list', me) }),
      // A good code of ours for a person who does not exist.
      await refused({ ...me, id: randomUUID() }),
    ]
    expect(new Set(answers.map((answer) => JSON.stringify(answer))).size).toBe(1)
    expect(places(id)).toBe('seat,seat')

    sql(`update public.registrations set link_version = 2 where public_id = '${me.id}'`)
    await refused(me)
    expect(places(id)).toBe('seat,seat')
    const renewed = { ...me, version: 2, code: linkCode('cancel-seat', { id: me.id, version: 2 }) }
    expect(await cancelRegistration(renewed)).toMatchObject({ ok: true })
  })
})

const message = (more: object = {}) => ({
  requestId: randomUUID(),
  name: 'Test Person',
  email: address(),
  about: 'question' as const,
  message: 'Can first years join?\n\nThank you',
  ...more,
})

describe('messages', () => {
  test('are saved once, with what they are about', async () => {
    const one = message()
    const answers = await Promise.all([sendMessage(one), sendMessage(one)])
    expect(answers).toEqual(Array(2).fill({ ok: true, data: { result: 'sent' } }))
    const rows = sql(
      `select json_build_array(name, about, body) from public.messages where email = '${one.email}'`,
    )
    expect(JSON.parse(rows)).toEqual(['Test Person', 'question', one.message])
  })

  test('sent again with better words change, until somebody answered', async () => {
    const one = message()
    const saved = () =>
      sql(`select body from public.messages where request_id = '${one.requestId}'`)
    await sendMessage(one)
    await sendMessage({ ...one, message: 'Better words' })
    expect(saved()).toBe('Better words')
    sql(`update public.messages set state = 'answered' where request_id = '${one.requestId}'`)
    await sendMessage({ ...one, message: 'Too late' })
    expect(saved()).toBe('Better words')
  })

  test('need words and a known topic', async () => {
    const answer = await sendMessage(message({ message: ' \n ', about: 'spam' }))
    expect(answer).toMatchObject({ ok: false, problem: 'invalid' })
    expect(Object.keys((!answer.ok && answer.fields) || {}).sort()).toEqual(['about', 'message'])
  })
})

describe('joining', () => {
  const join = () => ({
    name: 'Test Person',
    email: address(),
    phone: '9812345678',
    semester: '3' as const,
    message: '',
    interests: ['code' as const, 'events' as const],
  })
  /** The switch is shared, so it is only turned inside a transaction that ends in nothing. */
  const when = (isOpen: boolean, query: string) =>
    sql(
      `begin; update public.site_settings set joining_open = ${isOpen} where id = 1; ${query}; rollback`,
    )
  const request = `select public.join_request('Test Person', '${address()}', '{code}', '', 3)`

  test('saves a request only while it is open', () => {
    expect(when(true, request)).toBe('saved')
    expect(when(true, `${request}; ${request}`)).toBe('saved\nsaved')
    expect(when(false, request)).toBe('closed')
    const wait = `select public.join_wait('${address()}', gen_random_uuid())`
    expect(when(true, wait)).toBe('open')
    expect(when(false, wait)).toBe('saved')
  })

  test('tells a waiting person once for each time it opens', () => {
    const email = address()
    const ask = `select public.join_wait('${email}', '${randomUUID()}')`
    const row = `select told_at is null, turn_id from public.join_waiting_list where email = '${email}'`
    const tell = `select t.email from public.join_waiting_list w, public.join_tell(w.turn_id) t where w.email = '${email}'`
    const told = `update public.join_waiting_list set told_at = now() where email = '${email}'`
    const lines = when(false, [ask, row, ask, row, told, ask, row, told, tell, row].join('; '))
    const [, first, , same, , askedAgain, closedAgain] = lines.split('\n')
    expect(same).toBe(first)
    expect(askedAgain).toMatch(/^t\|/)
    expect(askedAgain).not.toBe(first)
    expect(closedAgain).toMatch(/^t\|/)
    expect(closedAgain).not.toBe(askedAgain)

    const add = `insert into public.join_waiting_list (email, told_at) values ('${email}', now())`
    expect(when(true, `${add}; ${tell}`)).toBe(email)
  })

  test('sends the form to the database, and passes its answer on', async () => {
    const rpc = vi.spyOn(adminDb, 'rpc')
    const answer = await askToJoin(join())
    expect(rpc).toHaveBeenCalledWith(
      'join_request',
      expect.objectContaining({ p_semester: 3, p_interests: ['code', 'events'] }),
    )
    const isOpen = sql(`select joining_open from public.site_settings`) === 't'
    expect(answer).toEqual({ ok: true, data: { result: isOpen ? 'saved' : 'closed' } })
    const waiting = await waitForJoining({ email: address() })
    expect(waiting).toEqual({ ok: true, data: { result: isOpen ? 'open' : 'saved' } })
    rpc.mockRestore()
  })

  test('every link we ever sent takes the person off the list', async () => {
    const email = address()
    const id = () => sql(`select public_id from public.join_waiting_list where email = '${email}'`)
    const ask = async () => {
      expect(await waitForJoining({ email })).toEqual({ ok: true, data: { result: 'saved' } })
      return linkValues(new URL(leaveJoiningListLink(id())).hash)
    }
    const oldest = await ask()
    const leave = async () => {
      expect(await leaveJoiningList(oldest)).toEqual({ ok: true, data: { result: 'left' } })
      expect(id()).toBe('')
    }
    sql(`update public.join_waiting_list set told_at = now() where email = '${email}'`)
    await ask()
    await leave()
    await ask()
    await leave()
    await Promise.all(Array.from({ length: 2 }, ask))
    await leave()
  })

  test('a person leaves the list with their own link only, as often as they like', async () => {
    const add = () =>
      sql(
        `insert into public.join_waiting_list (email) values ('${address()}') returning public_id`,
      )
    const isThere = (id: string) =>
      sql(`select count(*) from public.join_waiting_list where public_id = '${id}'`) === '1'
    const [me, other] = [add(), add()]
    const link = linkValues(new URL(leaveJoiningListLink(me)).hash)
    expect(await leaveJoiningList({ ...link, id: other })).toMatchObject({ problem: 'refused' })
    expect([isThere(me), isThere(other)]).toEqual([true, true])
    for (let i = 0; i < 2; i++) {
      expect(await leaveJoiningList(link)).toEqual({ ok: true, data: { result: 'left' } })
    }
    expect([isThere(me), isThere(other)]).toEqual([false, true])
  })
})

test('nothing private was printed by any test above', () => {
  expect(printed.join('\n')).not.toMatch(/@|Test Person|code=|first years/)
})
