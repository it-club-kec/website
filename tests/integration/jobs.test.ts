import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { GET as health } from '@/app/api/health/route'
import { maxDuration, POST as runRoute } from '@/app/api/jobs/run/route'
import { adminDb } from '@/lib/db/admin'
import { must } from '@/lib/db/must'
import { gmail } from '@/lib/email/gmail'
import { outlook } from '@/lib/email/outlook'
import type { Mail, Provider } from '@/lib/email/provider'
import { dailyEmails, monthlyEmails } from '@/lib/email/send'
import { env } from '@/lib/env'
import { handlers } from '@/lib/jobs/handlers'
import { runJobs } from '@/lib/jobs/run'
import { startFakeOutlook } from '../support/fake-outlook'
import { startFakeResend } from '../support/fake-resend'
import { startFakeSmtp } from '../support/fake-smtp'
import { sql, tag } from '../support/people'
import {
  address,
  dueNow,
  emailState,
  giveBackQuota,
  job,
  makeEvent,
  makePlace,
  mine,
  queue,
  reminderFor,
  removeMine,
  tomorrow,
  takenByMine,
  usedToday,
} from '../support/registrations'
import { answerFor } from '../support/server'

const service = vi.hoisted(() => ({
  url: '',
  used: 0,
  limitMs: 400,
  askedMs: 0,
  gmail: undefined as Provider | undefined,
}))
vi.mock('@/lib/email/provider', async (load) => {
  const real = await load<typeof import('@/lib/email/provider')>()
  return {
    ...real,
    deliverFromMailbox: async (mail: Mail) =>
      service.gmail?.(mail, 400) ?? { state: 'busy', note: 'no Gmail' },
    deliver: async (...[mail, askedMs]: Parameters<typeof real.deliver>) => {
      service.used += 1
      service.askedMs = askedMs
      const send = real.resend({ apiKey: 'made-up', url: service.url })
      const answer = await send(mail, service.limitMs)
      // The day gets back what the service clearly refused.
      if (answer.state !== 'sent' && answer.state !== 'unclear') service.used -= 1
      return answer
    },
  }
})
vi.mock('@/lib/jobs/run', async (load) => {
  const real = await load<typeof import('@/lib/jobs/run')>()
  return { ...real, runJobs: vi.fn(real.runJobs) }
})
vi.mock('next/server', async (load) => ({
  ...(await load<typeof import('next/server')>()),
  connection: async () => {},
}))

let resend: Awaited<ReturnType<typeof startFakeResend>>
let smtp: Awaited<ReturnType<typeof startFakeSmtp>>
const printed: string[] = []
const normal = { ...dailyEmails }

beforeAll(async () => {
  resend = await startFakeResend()
  smtp = await startFakeSmtp()
  service.gmail = gmail({ user: 'club@example.com', password: 'made up', connect: smtp.connect })
  service.url = resend.url
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation((...words) => void printed.push(words.join(' ')))
  }
}, 60_000)
beforeEach(() => {
  Object.assign(dailyEmails, { all: 100_000, bulk: 100_000 })
  Object.assign(monthlyEmails, { all: 100_000 })
})
afterEach(() => {
  resend.next.length = 0
})
afterAll(() => {
  resend.stop()
  smtp.stop()
  const { bulk } = takenByMine()
  removeMine()
  giveBackQuota(service.used, bulk)
})

const arrivedAt = (email: string) => resend.arrived.filter(({ to }) => to === email).length
const askedFor = (email: string) => resend.requests.filter(({ to }) => to === email).length

function seatJob(name?: string) {
  const place = makePlace(makeEvent().id, { name })
  return { ...place, key: queue('email.seat', { registration: place.id }) }
}

describe('one email', () => {
  test('arrives once, and its job is done', async () => {
    const { key, email } = seatJob()
    expect(await runJobs({ most: 1 })).toBe(1)
    expect(job(key)).toMatchObject({ state: 'done', attempts: 1, last_error: null })
    expect(emailState(email)).toBe('sent')
    expect(resend.arrived.at(-1)).toMatchObject({
      to: email,
      subject: 'You’re in: Made up event',
    })
    expect(resend.arrived.at(-1)?.text).toContain('Hi Test,')
  })

  test('is not sent twice when the worker dies in the middle of sending', async () => {
    const { key, email } = seatJob()
    const [claimed] = must(await adminDb.rpc('jobs_claim', { p_limit: 1 }))
    resend.next = ['takes it and never answers']
    // The service has the email, and this worker never gets to say so.
    service.limitMs = 60_000
    void handlers['email.seat']?.(claimed?.payload, false)
    await vi.waitFor(() => expect(arrivedAt(email)).toBe(1))
    service.limitMs = 400

    await runJobs({ most: 0 })
    expect(job(key).state).toBe('running')
    sql(
      `update private.jobs set locked_until = now() - interval '1 second' where idempotency_key = '${key}'`,
    )
    await runJobs({ most: 1 })
    expect(job(key)).toMatchObject({ state: 'done', attempts: 2 })
    expect(askedFor(email)).toBe(2)
    expect(arrivedAt(email)).toBe(1)
    expect(emailState(email)).toBe('sent')
  })

  test.each([
    ['takes it and never answers'],
    ['takes it and dies'],
    ['takes it and answers 500'],
    ['answers nonsense'],
    ['says the key is in use'],
  ] as const)('arrives once when the service %s', async (behaviour) => {
    const { key, email } = seatJob()
    resend.next = [behaviour]
    await runJobs({ most: 1 })
    expect(job(key)).toMatchObject({ state: 'waiting', attempts: 1 })
    expect(emailState(email)).toBe('sending')
    dueNow(key)
    await runJobs({ most: 1 })
    expect(job(key).state).toBe('done')
    expect(emailState(email)).toBe('sent')
    expect(arrivedAt(email)).toBe(1)
  })

  test('gives the service 10 seconds, and no more than it was told', async () => {
    seatJob()
    resend.next = ['takes it and never answers']
    const start = Date.now()
    await runJobs({ most: 1 })
    expect(Date.now() - start).toBeLessThan(3_000)
    expect(service.askedMs).toBe(10_000)
  })

  test('that never left our server may start again, and does not count', async () => {
    const { key, email } = seatJob()
    const before = usedToday()
    const gone = await startFakeResend()
    gone.stop()
    service.url = gone.url
    await runJobs({ most: 1 })
    service.url = resend.url
    expect(job(key)).toMatchObject({ state: 'waiting', last_error: 'Resend could not be reached.' })
    expect(emailState(email)).toBe('failed')
    expect(usedToday()).toEqual(before)
  })

  test('is marked for a person after three unclear answers, and left alone', async () => {
    const { key, email } = seatJob()
    resend.next = Array(3).fill('takes it and never answers')
    for (let i = 0; i < 3; i++) {
      dueNow(key)
      await runJobs({ most: 1 })
    }
    expect(job(key)).toMatchObject({ state: 'unknown', attempts: 3 })
    expect(emailState(email)).toBe('unknown')
    expect(askedFor(email)).toBe(3)
    expect(arrivedAt(email)).toBe(1)
  })

  test('is never repeated once the service may have forgotten the key', async () => {
    const { key, email } = seatJob()
    resend.next = ['takes it and never answers']
    await runJobs({ most: 1 })
    sql(
      `update private.email_messages set first_try_at = now() - interval '24 hours' where address = '${email}'`,
    )
    dueNow(key)
    await runJobs({ most: 1 })
    expect(job(key).state).toBe('unknown')
    expect(emailState(email)).toBe('unknown')
    expect(askedFor(email)).toBe(1)
  })

  test('is not repeated with other words after an unclear answer', async () => {
    const { id: event } = makeEvent()
    const { id, email } = makePlace(event)
    const key = queue('email.seat', { registration: id })
    resend.next = ['takes it and never answers']
    await runJobs({ most: 1 })
    sql(`update public.events set place = 'Another room' where id = ${event}`)
    dueNow(key)
    await runJobs({ most: 1 })
    expect(job(key).state).toBe('unknown')
    expect(askedFor(email)).toBe(1)
  })

  test('stays unclear when a clear "no" follows an unclear answer', async () => {
    const { key, email } = seatJob()
    resend.next = ['takes it and never answers', 'too busy', 'too busy']
    for (let i = 0; i < 3; i++) {
      dueNow(key)
      await runJobs({ most: 1 })
    }
    expect(job(key).state).toBe('unknown')
    expect(emailState(email)).toBe('unknown')
    expect(arrivedAt(email)).toBe(1)
  })
})

describe('a service that says no', () => {
  test('gets three tries when it is only busy, then a person sees it', async () => {
    const { key, email } = seatJob()
    resend.next = Array(3).fill('too busy')
    const waits: number[] = []
    for (let i = 0; i < 3; i++) {
      dueNow(key)
      await runJobs({ most: 1 })
      waits.push(Math.round((Date.parse(job(key).run_at) - Date.now()) / 60_000))
    }
    expect(waits.slice(0, 2)).toEqual([1, 10])
    expect(job(key)).toMatchObject({ state: 'failed', attempts: 3 })
    expect(arrivedAt(email)).toBe(0)
  })

  test('is not asked again when it refuses, and the note holds no address', async () => {
    const { key, email } = seatJob()
    resend.next = ['refuses']
    await runJobs({ most: 1 })
    expect(job(key)).toMatchObject({
      state: 'failed',
      last_error: 'Resend answered 422 validation_error',
    })
    expect(emailState(email)).toBe('failed')
  })

  test.each([
    ['does not know our key'],
    ['calls our key invalid with 400'],
    ['does not accept our domain'],
  ] as const)('that %s stops no email for good', async (behaviour) => {
    const jobs = [seatJob(), seatJob()]
    const before = usedToday()
    printed.length = 0
    for (let run = 0; run < 4; run++) {
      for (const { key } of jobs) dueNow(key)
      resend.next = [behaviour, behaviour]
      await runJobs({ most: 2 })
    }
    for (const { key, email } of jobs) {
      expect(job(key)).toMatchObject({ state: 'waiting', attempts: 0, waits_for_quota: false })
      const minutes = (Date.parse(job(key).run_at) - Date.now()) / 60_000
      expect(minutes).toBeGreaterThan(1)
      expect(minutes).toBeLessThan(15)
      expect(askedFor(email)).toBe(4)
    }
    expect(usedToday()).toEqual(before)
    expect(printed.filter((line) => line.includes('"level":"error"'))).toHaveLength(4)

    for (const { key } of jobs) dueNow(key)
    await runJobs({ most: 2 })
    for (const { key, email } of jobs) {
      expect(job(key).state).toBe('done')
      expect(arrivedAt(email)).toBe(1)
    }
  })

  test('with a used up day: the email waits, and arrives a day later', async () => {
    const { key, email } = seatJob()
    resend.next = ['daily limit']
    await runJobs({ most: 1 })
    expect(job(key)).toMatchObject({ state: 'waiting', attempts: 0, waits_for_quota: true })
    sql(
      `update private.email_messages set first_try_at = now() - interval '24 hours' where address = '${email}'`,
    )
    dueNow(key)
    await runJobs({ most: 1 })
    expect(job(key).state).toBe('done')
    expect(arrivedAt(email)).toBe(1)
  })
})

describe('the daily limit', () => {
  test('holds when two workers send at once, and the rest waits for tomorrow', async () => {
    const { id: event } = makeEvent()
    const places = Array.from({ length: 12 }, () => makePlace(event))
    const keys = places.map(({ id }) => queue('email.seat', { registration: id }))
    sql(
      `insert into private.email_quota (day) values ((now() at time zone 'UTC')::date) on conflict do nothing`,
    )
    const before = Number(
      sql(`select used from private.email_quota where day = (now() at time zone 'UTC')::date`),
    )
    dailyEmails.all = before + 5 + normal.keptForAccounts

    await Promise.all([runJobs({ most: 6 }), runJobs({ most: 6 })])
    const sent = places.reduce((sum, { email }) => sum + arrivedAt(email), 0)
    const waiting = keys.map(job).filter(({ state }) => state === 'waiting')
    expect(sent).toBe(5)
    expect(waiting).toHaveLength(7)
    for (const { waits_for_quota, attempts, run_at } of waiting) {
      expect({ waits_for_quota, attempts }).toEqual({ waits_for_quota: true, attempts: 0 })
      expect(new Date(run_at).toISOString()).toMatch(/T00:01:00/)
      expect(Date.parse(run_at)).toBeGreaterThan(Date.now())
    }
  })
})

test('what staff write counts for the bulk part, so it never stops the other emails', async () => {
  dailyEmails.bulk = 0
  const { id: event } = makeEvent()
  const { id } = makePlace(event)
  const letter = Number(
    sql(`insert into public.event_letters (request_id, event_id, audience, subject, body, people)
      values (gen_random_uuid(), ${event}, 'seat', 'Hi', 'Made up words.', 1) returning id`),
  )
  const key = queue('email.event_letter', { registration: id, letter })
  await runJobs({ most: 1 })
  expect(job(key)).toMatchObject({ state: 'waiting', waits_for_quota: true })
})

test('the bulk part of the day ends first, and the rest still goes out', async () => {
  dailyEmails.bulk = 0
  const spy = answerFor('join_tell', [{ email: address(), public_id: crypto.randomUUID() }])
  const bulk = queue('email.joining_open', { turn: crypto.randomUUID() })
  const { key } = seatJob()
  await runJobs({ most: 2 })
  spy.mockRestore()
  expect(job(bulk)).toMatchObject({ state: 'waiting', waits_for_quota: true })
  expect(job(key).state).toBe('done')
})

test('while emails are switched off, jobs wait and use no try', async () => {
  const { id, key, email } = seatJob()
  const spy = answerFor('email_begin', 'off')
  printed.length = 0
  for (let run = 0; run < 4; run++) {
    dueNow(key)
    await runJobs({ most: 1 })
  }
  spy.mockRestore()
  expect(job(key)).toMatchObject({ state: 'waiting', attempts: 0, waits_for_quota: false })
  expect(Date.parse(job(key).run_at)).toBeGreaterThan(Date.now() + 60_000)
  expect(printed).toEqual([])
  expect(askedFor(email)).toBe(0)
  const begin = (kind: string) => `select public.email_begin('${mine}/${kind}', '${kind}',
    '${address()}', 'x', false, 100000, 0)`
  const answers = sql(`begin; update public.site_settings set email_on = false where id = 1;
    ${begin('seat')}; ${begin('account')}; rollback`)
  expect(answers).toBe('off\nsend')
  expect(id).toBeGreaterThan(0)
})

describe('the worker', () => {
  test('keeps a job locked for longer than the route may run', async () => {
    const { key } = seatJob()
    resend.next = ['takes it and never answers']
    const run = runJobs({ most: 1 })
    await vi.waitFor(() => expect(job(key).state).toBe('running'))
    const { locked_until } = job(key)
    expect(Date.parse(locked_until ?? '') - Date.now()).toBeGreaterThan(maxDuration * 1000)
    await run
  })

  test('takes no try from a job that waits behind a slow one', async () => {
    const [slow, next] = [seatJob(), seatJob()]
    resend.next = ['takes it and never answers']
    service.limitMs = 1_500
    const run = runJobs({ most: 2 })
    await vi.waitFor(() => expect(arrivedAt(slow.email)).toBe(1))
    expect(job(next.key)).toMatchObject({ state: 'waiting', attempts: 0 })
    await run
    service.limitMs = 400
    expect(job(next.key)).toMatchObject({ state: 'done', attempts: 1 })
  })

  test('writes in the log what a dead worker left behind for good', async () => {
    const cutOff = (attempts: number, options = {}) => {
      const key = queue('email.seat', { registration: 0 }, options)
      sql(`update private.jobs set state = 'running', attempts = ${attempts}, lock_token = gen_random_uuid(),
        locked_until = now() - interval '1 second' where idempotency_key = '${key}'`)
      return key
    }
    const [again, givenUp, unsafe] = [cutOff(1), cutOff(3), cutOff(1, { repeatSafe: false })]
    printed.length = 0
    await runJobs({ most: 0 })
    await runJobs({ most: 0 })
    expect([again, givenUp, unsafe].map((key) => job(key).state)).toEqual([
      'waiting',
      'failed',
      'unknown',
    ])
    const lines = printed.map((line) => JSON.parse(line) as object)
    const note = 'The worker stopped before it finished.'
    expect(lines).toHaveLength(2)
    for (const result of ['failed', 'unknown']) {
      expect(lines).toContainEqual({ level: 'error', action: 'job.email.seat', result, note })
    }
    await runJobs({ most: 1 })
  })

  test('keeps a kind it does not know for a day, and goes on with the next job', async () => {
    const unknown = queue('nobody.knows', {})
    const builtIn = queue('constructor', {})
    const { key } = seatJob()
    const last_error = 'Nothing on the site knows this kind of job.'
    expect(await runJobs({ most: 3 })).toBe(3)
    for (const odd of [unknown, builtIn]) {
      expect(job(odd)).toMatchObject({ state: 'waiting', attempts: 0, last_error })
    }
    expect(job(key).state).toBe('done')

    const later = (hours: number) =>
      sql(`update private.jobs set run_at = now() - interval '1 day', priority = 1,
        created_at = now() - interval '9 days', unknown_since = now() - interval '${hours} hours'
        where idempotency_key = '${unknown}'`)
    later(23)
    await runJobs({ most: 1 })
    expect(job(unknown)).toMatchObject({ state: 'waiting', attempts: 0 })
    later(25)
    await runJobs({ most: 1 })
    expect(job(unknown)).toMatchObject({ state: 'failed', last_error })
  })

  test('does a job whose code came later', async () => {
    const { key, email } = seatJob()
    const known = handlers['email.seat']!
    delete handlers['email.seat']
    try {
      await runJobs({ most: 1 })
    } finally {
      handlers['email.seat'] = known
    }
    expect(job(key)).toMatchObject({ state: 'waiting', attempts: 0 })
    dueNow(key)
    await runJobs({ most: 1 })
    expect(job(key).state).toBe('done')
    expect(arrivedAt(email)).toBe(1)
  })

  test('refuses a job with odd content', async () => {
    const key = queue('email.seat', { registration: 'all', extra: true })
    await runJobs({ most: 1 })
    expect(job(key)).toMatchObject({ state: 'failed', attempts: 1 })
  })

  test('takes nothing that it could not finish in time', async () => {
    const { key, email } = seatJob()
    expect(await runJobs({ seconds: 10, most: 1 })).toBe(0)
    expect(job(key)).toMatchObject({ state: 'waiting', attempts: 0 })
    await runJobs({ most: 1 })
    expect(arrivedAt(email)).toBe(1)
  })

  test('two workers never do the same job', async () => {
    const { id: event } = makeEvent()
    const places = Array.from({ length: 8 }, () => makePlace(event))
    for (const { id } of places) queue('email.seat', { registration: id })
    await Promise.all([runJobs({ most: 4 }), runJobs({ most: 4 })])
    expect(places.map(({ email }) => askedFor(email))).toEqual(Array(8).fill(1))
  })

  test('keeps the words of an error out of the queue', async () => {
    const { key } = seatJob()
    vi.spyOn(adminDb, 'from').mockImplementationOnce(() => {
      throw new Error('asha@example.com wrote something private')
    })
    await runJobs({ most: 1 })
    expect(job(key)).toMatchObject({ state: 'waiting', last_error: 'Stopped by an error: Error' })
  })
})

describe('the rest with Gmail', () => {
  /** Waits for tomorrow, and then somebody presses the button. */
  const pressed = (key: string) =>
    sql(`update private.jobs set way = 'gmail' where idempotency_key = '${key}'`)
  const row = (email: string) =>
    sql(`select way, state, outcome from private.email_messages where address = '${email}'`)

  test('goes through Gmail once, uses nothing of the day, and never goes out again', async () => {
    const { id, key, email } = seatJob()
    pressed(key)
    const { used } = usedToday()
    const asked = resend.requests.length
    await runJobs({ most: 1 })
    expect(job(key).state).toBe('done')
    expect(row(email)).toBe('gmail|sent|sent')
    expect(smtp.arrived.map(({ to }) => to)).toEqual([`<${email}>`])
    expect(usedToday().used).toBe(used)

    for (const isPressed of [true, false]) {
      const again = queue('email.seat', { registration: id })
      if (isPressed) pressed(again)
      await runJobs({ most: 1 })
      expect(job(again).state).toBe('done')
    }
    expect(smtp.arrived).toHaveLength(1)
    expect(resend.requests).toHaveLength(asked)
  })

  test('a connection that breaks in the middle is "unknown", and nobody repeats it', async () => {
    const { id, key, email } = seatJob()
    pressed(key)
    smtp.next = ['breaks after the letter']
    const before = smtp.arrived.length
    await runJobs({ most: 1 })
    expect(job(key).state).toBe('unknown')
    expect(row(email)).toBe('gmail|unknown|sent')
    const again = queue('email.seat', { registration: id })
    await runJobs({ most: 1 })
    expect(job(again).state).toBe('unknown')
    expect(smtp.arrived).toHaveLength(before + 1)
    expect(askedFor(email)).toBe(0)
  })

  test.each(['refuses the password', 'is over its daily limit', 'is busy'] as const)(
    'when Gmail %s the email waits for Resend again',
    async (behaviour) => {
      const { key, email } = seatJob()
      pressed(key)
      smtp.next = [behaviour]
      await runJobs({ most: 1 })
      expect(job(key)).toMatchObject({ state: 'waiting', way: 'resend', waits_for_quota: true })
      dueNow(key)
      await runJobs({ most: 1 })
      expect(job(key).state).toBe('done')
      expect(arrivedAt(email)).toBe(1)
      expect(row(email)).toBe('resend|sent|sent')
    },
  )
})

test('the rest goes through Outlook too, and an unclear answer is never repeated', async () => {
  const fake = await startFakeOutlook()
  const before = service.gmail
  service.gmail = outlook({
    user: 'club@example.com',
    tenant: 'college.example.com',
    clientId: 'made up',
    clientSecret: 'made up',
    loginUrl: fake.url,
    graphUrl: fake.url,
  })
  try {
    const states = []
    for (const behaviour of ['ok', 'takes it and dies', 'has no right to send'] as const) {
      const { key, email } = seatJob()
      sql(`update private.jobs set way = 'gmail' where idempotency_key = '${key}'`)
      fake.next = [behaviour]
      await runJobs({ most: 1 })
      states.push([
        job(key).state,
        sql(`select way, state from private.email_messages where address = '${email}'`),
      ])
    }
    expect(states).toEqual([
      ['done', 'gmail|sent'],
      ['unknown', 'gmail|unknown'],
      ['waiting', 'gmail|failed'],
    ])
    expect(fake.requests).toHaveLength(3)
  } finally {
    service.gmail = before
    fake.stop()
  }
})

describe('the row as it is now', () => {
  test('a removed or cancelled person gets nothing', async () => {
    const { id: event } = makeEvent()
    const removed = makePlace(event)
    const cancelled = makePlace(event)
    const keys = [removed, cancelled].map(({ id }) => queue('email.seat', { registration: id }))
    sql(`delete from public.registrations where id = ${removed.id}`)
    sql(`update public.registrations set state = 'cancelled' where id = ${cancelled.id}`)
    await runJobs({ most: 2 })
    expect(keys.map((key) => job(key).state)).toEqual(['done', 'done'])
    expect(askedFor(removed.email) + askedFor(cancelled.email)).toBe(0)
  })

  test('an event that is hidden for a moment keeps its emails waiting', async () => {
    const { id: event } = makeEvent({ set: { state: `'draft'` } })
    const { id, email } = makePlace(event)
    const key = queue('email.seat', { registration: id })
    await runJobs({ most: 1 })
    expect(job(key)).toMatchObject({ state: 'waiting', attempts: 0 })
    sql(`update public.events set state = 'published' where id = ${event}`)
    dueNow(key)
    await runJobs({ most: 1 })
    expect(job(key).state).toBe('done')
    expect(arrivedAt(email)).toBe(1)
  })

  test('a reminder goes out once, only for the time it was made for, and to who still wants it', async () => {
    const { id: event } = makeEvent({ set: tomorrow })
    const { id, email } = makePlace(event)
    const old = reminderFor(id)
    const remind = async (payload = reminderFor(id)) => {
      const key = queue('email.reminder', payload)
      await runJobs({ most: 1 })
      return job(key)
    }
    await remind()
    await remind()
    expect(arrivedAt(email)).toBe(1)
    expect(resend.arrived.at(-1)?.subject).toContain('Tomorrow, ')

    sql(`update public.events set starts_at = starts_at + interval '6 days',
      ends_at = ends_at + interval '6 days' where id = ${event}`)
    expect(await remind(old)).toMatchObject({ state: 'done', last_error: expect.any(String) })
    expect(arrivedAt(email)).toBe(1)
    await remind()
    expect(arrivedAt(email)).toBe(2)

    sql(`update public.events set starts_at = starts_at + interval '1 day',
      ends_at = ends_at + interval '1 day' where id = ${event}`)
    sql(`update public.registrations set reminders = '{3h}' where id = ${id}`)
    await remind()
    expect(arrivedAt(email)).toBe(2)
  })

  test('nobody is reminded of a cancelled event, and everybody hears of it once', async () => {
    const { id: event } = makeEvent({ set: tomorrow })
    const { id, email } = makePlace(event)
    const reminder = reminderFor(id)
    sql(`update public.events set cancelled_at = now(), cancel_reason = 'The hall is flooded.'
      where id = ${event}`)
    for (const kind of ['email.seat', 'email.event_changed', 'email.free_seat']) {
      queue(kind, { registration: id })
    }
    queue('email.reminder', reminder)
    await runJobs({ most: 4 })
    expect(arrivedAt(email)).toBe(0)
    queue('email.event_cancelled', { registration: id })
    queue('email.event_cancelled', { registration: id })
    await runJobs({ most: 2 })
    expect(arrivedAt(email)).toBe(1)
    expect(resend.arrived.at(-1)?.text).toContain('The hall is flooded.')
  })

  test('an email that waits still arrives when its event moves to a later day', async () => {
    const start = Date.now() + 2_000
    const { id: event, slug } = makeEvent({
      seats: 1,
      waitingList: true,
      set: { starts_at: `'${new Date(start).toISOString()}'` },
    })
    const people = [address(), address()]
    const signUp = (p_email: string) =>
      adminDb.rpc('take_seat', {
        p_request_id: crypto.randomUUID(),
        p_event_slug: slug,
        p_name: 'Test Person',
        p_email,
      })
    const [first, second] = [must(await signUp(people[0]!)), must(await signUp(people[1]!))]
    expect([first, second]).toMatchObject([{ result: 'seat' }, { result: 'waiting' }])
    sql(`update public.events set seat_limit = 2 where id = ${event};
      update public.events set starts_at = starts_at + interval '5 days' where id = ${event};
      update private.jobs set priority = 1, run_at = '2001-01-01' where payload ->> 'registration' in
        (select id::text from public.registrations where event_id = ${event})`)
    await vi.waitFor(() => expect(Date.now()).toBeGreaterThan(start + 500), 5_000)
    await runJobs({ most: 3 })
    expect(people.map(arrivedAt)).toEqual([1, 1])
    expect(resend.arrived.at(-1)?.subject).toContain('Made up event')
  })

  const letterTo = (event: number, audience: string, more = '') =>
    Number(
      sql(`insert into public.event_letters (request_id, event_id, audience, subject, body, people${more && ', created_at'})
        values (gen_random_uuid(), ${event}, '${audience}', 'About your place', 'Made up words.', 1${more && `, ${more}`})
        returning id`),
    )

  test('a letter to one group stops for whoever is in the other one now', async () => {
    const { id: event } = makeEvent()
    const seated = makePlace(event)
    const waiting = makePlace(event, { state: 'waiting' })
    for (const audience of ['seat', 'waiting', 'everyone']) {
      const letter = letterTo(event, audience)
      queue('email.event_letter', { registration: seated.id, letter })
      queue('email.event_letter', { registration: waiting.id, letter })
    }
    await runJobs({ most: 6 })
    expect([seated, waiting].map(({ email }) => arrivedAt(email))).toEqual([2, 2])
  })

  test('a letter from before the start is not sent after it, a later one is', async () => {
    const { id: event } = makeEvent({ set: { starts_at: `now() - interval '1 hour'` } })
    const { id, email } = makePlace(event)
    const before = letterTo(event, 'everyone', `now() - interval '2 hours'`)
    for (const letter of [before, letterTo(event, 'everyone')]) {
      queue('email.event_letter', { registration: id, letter })
    }
    await runJobs({ most: 2 })
    expect(arrivedAt(email)).toBe(1)
  })

  test('an event that is deleted or over sends nothing', async () => {
    const settings: Record<string, string>[] = [
      { deleted_at: 'now()' },
      { starts_at: `now() - interval '1 hour'` },
    ]
    for (const set of settings) {
      const { id, email } = makePlace(makeEvent({ set: { ...tomorrow, ...set } }).id)
      queue('email.reminder', reminderFor(id))
      await runJobs({ most: 1 })
      expect(askedFor(email)).toBe(0)
    }
  })

  test('a change goes out once for each time that people are told', async () => {
    const { id: event } = makeEvent()
    const { id, email } = makePlace(event, { state: 'waiting' })
    const tell = async (round: number) => {
      sql(`insert into public.event_told (event_id, round, starts_at, ends_at, place)
        select id, ${round}, starts_at, ends_at, place from public.events where id = ${event}
        on conflict (event_id) do update set round = excluded.round`)
      queue('email.event_changed', { registration: id })
      await runJobs({ most: 1 })
    }
    await tell(1)
    sql(`update public.events set title = 'Another title' where id = ${event}`)
    await tell(1)
    expect(arrivedAt(email)).toBe(1)
    sql(`update public.events set place = 'Hall B' where id = ${event}`)
    await tell(2)
    expect(arrivedAt(email)).toBe(2)
    expect(resend.arrived.at(-1)?.text).toContain('Hall B')
    expect(resend.arrived.at(-1)?.text).toContain('Leave the waiting list')
  })

  test('reminders are queued once, at the moments each person chose', async () => {
    const { id: event } = makeEvent({
      set: { starts_at: `'2033-03-03 10:00+05:45'`, ends_at: `'2033-03-03 12:00+05:45'` },
    })
    const seat = makePlace(event)
    sql(`update public.registrations set reminders = '{1d,3h}',
      created_at = now() - interval '1 day' where id = ${seat.id}`)
    makePlace(event, { state: 'waiting' })
    const queued = (at: string) => {
      sql(`select private.reminders_queue('${at}+05:45')`)
      // One job for each person, or one for the group when others used up the emails of this day.
      return sql(`select string_agg(coalesce(payload ->> 'before', payload -> 'payload' ->> 'before'),
        ',' order by id) from private.jobs
        where payload ->> 'registration' = '${seat.id}' or payload ->> 'event' = '${event}'`)
    }
    expect(queued('2033-02-28 10:05')).toBe('')
    expect(queued('2033-03-02 09:59')).toBe('')
    expect(queued('2033-03-02 10:00')).toBe('1d')
    expect(queued('2033-03-02 10:05')).toBe('1d')
    expect(queued('2033-03-03 07:00')).toBe('1d,3h')
    expect(queued('2033-03-03 07:05')).toBe('1d,3h')
  })
})

test('a file that was deleted is gone, also when the job runs twice', async () => {
  const path = `${mine}/${tag()}.webp`
  const files = adminDb.storage.from('site')
  const { error } = await files.upload(path, new Blob(['made up'], { type: 'image/webp' }))
  expect(error).toBeNull()
  const first = queue('files.delete', { bucket: 'site', path })
  const second = queue('files.delete', { bucket: 'site', path })
  const wrong = queue('files.delete', { bucket: 'nowhere', path })
  await runJobs({ most: 3 })
  expect((await files.exists(path)).data).toBe(false)
  expect([first, second, wrong].map((key) => job(key).state)).toEqual(['done', 'done', 'failed'])
})

describe('/api/jobs/run', () => {
  const call = (authorization?: string) =>
    runRoute(
      new Request('http://localhost/api/jobs/run', {
        method: 'POST',
        headers: authorization ? { authorization } : {},
      }),
    )

  test('does nothing without the right secret', async () => {
    vi.mocked(runJobs).mockClear()
    for (const wrong of [
      undefined,
      'Bearer ',
      'Bearer x',
      env.JOBS_SECRET,
      `bearer ${env.JOBS_SECRET}`,
    ]) {
      const answer = await call(wrong)
      expect([answer.status, await answer.text()]).toEqual([401, 'no'])
    }
    expect(runJobs).not.toHaveBeenCalled()
  })

  test('answers only "ok" or "no"', async () => {
    vi.mocked(runJobs).mockResolvedValueOnce(3)
    const good = await call(`Bearer ${env.JOBS_SECRET}`)
    expect([good.status, await good.text()]).toEqual([200, 'ok'])
    vi.mocked(runJobs).mockRejectedValueOnce(new Error('private words'))
    const bad = await call(`Bearer ${env.JOBS_SECRET}`)
    expect([bad.status, await bad.text()]).toEqual([500, 'no'])
  })
})

describe('/api/health', () => {
  const ask = async () => {
    const answer = await health()
    return [answer.status, await answer.text(), answer.headers.get('cache-control')]
  }

  test('is "not ok" when a job is 15 minutes late', async () => {
    const key = queue('nobody.knows', {})
    expect(await ask()).toEqual([503, 'not ok', 'no-store'])
    sql(`delete from private.jobs where idempotency_key = '${key}'`)
  })

  test('is "ok" when the database says so, and "not ok" when it is silent', async () => {
    const real = env.SUPABASE_URL
    const answers = (response: () => Promise<Response>) =>
      vi.spyOn(globalThis, 'fetch').mockImplementationOnce(response)
    answers(async () => Response.json(true))
    expect(await ask()).toEqual([200, 'ok', 'no-store'])
    answers(async () => {
      throw new TypeError(`no answer from ${real}`)
    })
    expect(await ask()).toEqual([503, 'not ok', 'no-store'])
  })
})

test('nothing private was printed by any test above', () => {
  const words = printed.join('\n')
  expect(words).toContain('"action":"job.')
  expect(words).not.toMatch(/@|Test Person|private words|wrote something|code=/)
})
