import { randomUUID } from 'node:crypto'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { POST } from '@/app/(dashboard)/dashboard/events/[id]/check-in/send/route'
import { keyOf } from '@/features/check-in/guest'
import { sendCheckIns } from '@/features/check-in/send'
import { ticketCode } from '@/lib/links'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { makeEvent, makePlace, removeMine } from '../support/registrations'
import { browser } from '../support/request'

const maintainer = await makePerson('maintainer')
beforeEach(() => logInWithApp(maintainer))
afterAll(() => {
  removeMine()
  removePeople()
})

const keyFor = (id: string, version = 1) => keyOf(ticketCode({ id, version }))
const scan = (key: string, more = {}) => ({
  id: randomUUID(),
  key,
  at: new Date().toISOString(),
  undo: false,
  ...more,
})
const cameTo = (event: number) =>
  Number(
    sql(`select count(*) from public.check_ins c join public.registrations g
      on g.id = c.registration_id where g.event_id = ${event}`),
  )
async function send(event: number, scans: ReturnType<typeof scan>[] = []) {
  const answer = await sendCheckIns({ event, scans })
  if (!answer.ok) throw new Error(answer.message)
  return answer.data
}

test('only maintainers and admins past the second step get the names or save a scan', async () => {
  const { id: event } = makeEvent()
  const key = await keyFor(makePlace(event).publicId)
  const people = [
    { who: null, problem: 'login' },
    { who: await makePerson('writer'), problem: 'not_allowed' },
    { who: await makePerson('maintainer', 'disabled'), problem: 'not_allowed' },
    { who: await makePerson('admin'), problem: 'second_step' },
  ]
  for (const { who, problem } of people) {
    browser.cookies.clear()
    if (who) await (problem === 'second_step' ? logIn : logInWithApp)(who)
    const answer = await sendCheckIns({ event, scans: [scan(key)] })
    expect(answer).toMatchObject({ ok: false, problem })
    expect(JSON.stringify(answer)).not.toContain('Test Person')
  }
  expect(cameTo(event)).toBe(0)
})

test('a phone gets names and hashes of people with a seat, and nothing else', async () => {
  const { id: event } = makeEvent()
  const seat = makePlace(event, { name: 'Asha' })
  makePlace(event, { name: 'Bina', state: 'waiting' })
  makePlace(event, { name: 'Chandra', state: 'cancelled' })
  const { guests } = await send(event)
  expect(guests).toEqual([{ key: await keyFor(seat.publicId), name: 'Asha', at: null, scan: null }])
  const all = JSON.stringify(guests)
  for (const secret of [seat.email, seat.publicId, ticketCode({ id: seat.publicId, version: 1 })]) {
    expect(all).not.toContain(secret)
  }
})

test('two phones that scan the same 50 people and send twice end at exactly 50', async () => {
  const { id: event } = makeEvent()
  const keys = await Promise.all(
    Array.from({ length: 50 }, () => keyFor(makePlace(event).publicId)),
  )
  const first = keys.map((key) => scan(key))
  const second = keys.toReversed().map((key) => scan(key))
  await Promise.all([first, second, first, second].map((scans) => send(event, scans)))
  expect(cameTo(event)).toBe(50)
  const { guests } = await send(event)
  expect(guests.filter(({ at }) => at)).toHaveLength(50)
  const one = guests[0]!
  const after = await send(event, [scan(one.key, { id: one.scan, undo: true })])
  expect(after.guests[0]).toMatchObject({ key: one.key, at: null, scan: null })
  // The phone got no answer the first time and sends its old scans once more.
  await send(
    event,
    [...first, ...second].filter(({ id }) => id === one.scan),
  )
  expect(cameTo(event)).toBe(49)
}, 30_000)

test('the phone hears which scans did not count, and the others are saved', async () => {
  const { id: event } = makeEvent()
  const good = makePlace(event)
  const gone = makePlace(event, { state: 'cancelled' })
  const elsewhere = makePlace(makeEvent().id)
  const scans = await Promise.all(
    [gone, good, elsewhere].map(async ({ publicId }) => scan(await keyFor(publicId))),
  )
  scans.push(scan(await keyFor(good.publicId, 2)))
  const { lost } = await send(event, scans)
  expect(lost.toSorted()).toEqual([scans[0], scans[2], scans[3]].map((one) => one!.id).toSorted())
  expect(cameTo(event)).toBe(1)
})

test('the address takes a scan from our own page only', async () => {
  const { id: event } = makeEvent()
  makePlace(event)
  const ask = (origin: string | null, body: string) =>
    POST(
      new Request('https://club.example.test/dashboard/events/1/check-in/send', {
        method: 'POST',
        headers: { host: 'club.example.test', ...(origin && { origin }) },
        body,
      }),
    )
  const right = JSON.stringify({ event, scans: [] })
  for (const origin of [
    null,
    'null',
    'https://evil.example',
    'https://club.example.test.evil.example',
  ]) {
    expect((await ask(origin, right)).status).toBe(403)
  }
  const own = 'https://club.example.test'
  expect(await (await ask(own, right)).json()).toMatchObject({ ok: true })
  for (const wrong of [
    '',
    '[]',
    '{"event":1,"scans":[],"more":1}',
    '{"event":"1; drop","scans":[]}',
  ]) {
    expect(await (await ask(own, wrong)).json()).toMatchObject({ ok: false, problem: 'invalid' })
  }
})
