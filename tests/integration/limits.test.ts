import { browser } from '../support/request'
import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { askToJoin, leaveJoiningList, waitForJoining } from '@/features/joining/actions'
import { sendMessage } from '@/features/messages/actions'
import { cancelRegistration, placeOfLink, registerForEvent } from '@/features/registration/actions'
import { linkCode } from '@/lib/links'
import { isHuman } from '@/lib/turnstile'
import { address, makeEvent, mine, removeMine } from '../support/registrations'
import { sql } from '../support/sql'
import { openManyConnections, triedBefore } from '../support/server'

vi.mock('@/lib/turnstile', () => ({
  isHuman: vi.fn(async (token?: string) => token === 'a person'),
}))

const person = 'a person'
const minute = 60
const hour = 60 * minute
const inAMinute = 'Too many tries. Wait a minute and try again.'
const inAnHour = 'Too many tries. Try again in an hour.'
let slug = ''

beforeAll(() => {
  openManyConnections()
  slug = makeEvent().slug
})
beforeEach(() => {
  const parts = randomBytes(12).toString('hex').match(/.{4}/g) ?? []
  browser.address = ['2001', 'db8', ...parts].join(':')
  vi.mocked(isHuman).mockClear()
})
afterAll(removeMine)

const name = 'Test Person'
const link = (purpose: 'cancel-seat' | 'leave-joining-list') => {
  const id = randomUUID()
  return { id, version: 1, code: linkCode(purpose, { id, version: 1 }) }
}
const signUp = (token?: string, email = address()) =>
  registerForEvent({ requestId: randomUUID(), event: slug, name, email }, token)

const actions = {
  'event.register': (email: string, token = person) => signUp(token, email),
  'event.cancel': (_: string, token = person) => cancelRegistration(link('cancel-seat'), token),
  'message.send': (email: string, token = person) =>
    sendMessage({ requestId: randomUUID(), name, email, about: 'other', message: 'Hello' }, token),
  'joining.ask': (email: string, token = person) =>
    askToJoin(
      { name, email, phone: '9812345678', semester: '3', message: '', interests: [] },
      token,
    ),
  'joining.wait': (email: string, token = person) => waitForJoining({ email }, token),
  'joining.leave': (_: string, token = person) =>
    leaveJoiningList(link('leave-joining-list'), token),
}
type Name = keyof typeof actions

describe('a campus behind one address', () => {
  test('200 people sign up in the same minute', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    const answers = await Promise.all(Array.from({ length: 200 }, () => signUp(person)))
    const why = log.mock.calls.flat()
    log.mockRestore()
    // "no answer" here means that this computer needed more than 8 seconds for one question.
    expect({ failed: answers.filter(({ ok }) => !ok), why }).toEqual({ failed: [], why: [] })
  }, 30_000)

  test('counting does not wait for the disk, because everybody waits for the same counter', () => {
    const lines = sql(`begin; select public.rate_limit_ok('${mine}', 1, 60);
      show synchronous_commit; rollback; show synchronous_commit`)
    expect(lines).toBe('t\noff\non')
  })

  test('300 tries by a bot take no place from a real person', async () => {
    const bots = await Promise.all(Array.from({ length: 300 }, () => signUp()))
    expect(new Set(bots.map((answer) => !answer.ok && answer.problem))).toEqual(
      new Set(['refused']),
    )
    expect(await signUp(person)).toMatchObject({ ok: true })
  }, 30_000)
})

describe.each(Object.keys(actions) as Name[])('%s', (action) => {
  test('a flood is stopped before anyone asks who is human', async () => {
    triedBefore(`${action}:any:${browser.address}`, 599, minute)
    await actions[action](address(), 'a bot')
    expect(isHuman).toHaveBeenCalledTimes(1)
    const answer = await actions[action](address(), 'a bot')
    expect(answer).toMatchObject({ problem: 'too_many', message: inAMinute })
    expect(isHuman).toHaveBeenCalledTimes(1)
  })
})

test('looking at a link needs no human check, but a flood of looks is stopped', async () => {
  triedBefore(`event.look:any:${browser.address}`, 599, minute)
  expect(await placeOfLink(link('cancel-seat'))).toMatchObject({ problem: 'refused' })
  expect(await placeOfLink(link('cancel-seat'))).toMatchObject({ problem: 'too_many' })
  expect(isHuman).not.toHaveBeenCalled()
})

test.each<[Name, 'email' | 'address', string, number, number, string]>([
  ['event.register', 'email', 'email:', 3, minute, inAMinute],
  ['event.register', 'address', 'minute:', 200, minute, inAMinute],
  ['event.register', 'address', 'hour:', 1000, hour, inAnHour],
  ['message.send', 'email', 'email:', 5, hour, inAnHour],
  ['message.send', 'address', 'address:', 300, hour, inAnHour],
  ['joining.ask', 'email', 'email:', 5, hour, inAnHour],
  ['joining.ask', 'address', 'address:', 300, hour, inAnHour],
  ['joining.wait', 'email', 'email:', 5, hour, inAnHour],
  ['joining.wait', 'address', 'address:', 300, hour, inAnHour],
])('%s by one %s (%s): %i in %i seconds, then "%s"', async (...row) => {
  const [action, by, prefix, max, seconds, message] = row
  const email = address()
  const who = by === 'email' ? email : browser.address
  triedBefore(`${action}:${prefix}${who}`, max - 1, seconds)
  const send = () => actions[action](by === 'email' ? email : address())
  expect(await send()).toMatchObject({ ok: true })
  expect(await send()).toEqual({ ok: false, problem: 'too_many', message })
})
