import '../support/request'
import { createHmac, randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { POST as authEmail } from '@/app/api/webhooks/auth-email/route'
import { POST as resendWebhook } from '@/app/api/webhooks/resend/route'
import { loggedMail, type Delivery } from '@/lib/email/provider'
import { dailyEmails, sendEmail } from '@/lib/email/send'
import { env } from '@/lib/env'
import { handlers } from '@/lib/jobs/handlers'
import { contactId, isLinkCode } from '@/lib/links'
import { linkValues } from '@/lib/link-values'
import { makePerson, removePeople, sql, tag } from '../support/people'
import {
  address,
  emailState,
  giveBackQuota,
  makeEvent,
  makePlace,
  mine,
  reminderFor,
  removeMine,
  tomorrow,
} from '../support/registrations'
import { answerFor } from '../support/server'

const keys = vi.hoisted(() => {
  const made = () => Buffer.from(crypto.getRandomValues(new Uint8Array(32)))
  const [hook, resend] = [made(), made()]
  process.env.EMAIL_PROVIDER = 'log'
  process.env.AUTH_EMAIL_HOOK_SECRET = `v1,whsec_${hook.toString('base64')}`
  process.env.RESEND_WEBHOOK_SECRET = `whsec_${resend.toString('base64')}`
  return { hook, resend }
})

const count = vi.hoisted(() => ({ used: 0, limitMs: 0, next: [] as Delivery[] }))
vi.mock('@/lib/email/provider', async (load) => {
  const real = await load<typeof import('@/lib/email/provider')>()
  return {
    ...real,
    deliver: async (...[mail, limitMs]: Parameters<typeof real.deliver>) => {
      count.used += 1
      count.limitMs = limitMs
      const answer = count.next.shift() ?? (await real.deliver(mail, limitMs))
      // The day gets back what the service clearly refused.
      if (answer.state !== 'sent' && answer.state !== 'unclear') count.used -= 1
      return answer
    },
  }
})

const site = env.NEXT_PUBLIC_SITE_URL
const printed: string[] = []
const normal = { ...dailyEmails }

beforeAll(async () => {
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation((...words) => void printed.push(words.join(' ')))
  }
}, 120_000)
beforeEach(() => {
  loggedMail.length = 0
  Object.assign(dailyEmails, { ...normal, all: 100_000, bulk: 100_000 })
})
afterAll(() => {
  removeMine()
  removePeople()
  giveBackQuota(count.used, 1)
})

type Signed = { id?: string; time?: number; by?: Buffer }
function signed(name: 'webhook' | 'svix', body: object, { id, time, by }: Signed = {}) {
  const text = JSON.stringify(body)
  const sender = id ?? `${mine}-${tag()}`
  const at = String(time ?? Math.floor(Date.now() / 1000))
  const key = by ?? (name === 'webhook' ? keys.hook : keys.resend)
  const signature = createHmac('sha256', key).update(`${sender}.${at}.${text}`).digest('base64')
  return new Request('http://localhost/api/webhooks', {
    method: 'POST',
    headers: {
      [`${name}-id`]: sender,
      [`${name}-timestamp`]: at,
      [`${name}-signature`]: `v1,${signature}`,
    },
    body: text,
  })
}
const minutesAgo = (minutes: number) => Math.floor(Date.now() / 1000) - minutes * 60

describe('emails of the login service', () => {
  const hook = (type: string, to: string, more: { user?: object; data?: object } = {}) => ({
    user: { id: randomUUID(), email: to, ...more.user },
    email_data: {
      token: '123456',
      token_hash: `made_up_${tag()}`,
      redirect_to: 'https://evil.example/steal',
      email_action_type: type,
      site_url: 'https://evil.example',
      token_new: '',
      token_hash_new: '',
      ...more.data,
    },
  })

  test.each([
    ['signup', '/login/confirm'],
    ['recovery', '/reset-password'],
    ['invite', '/reset-password'],
  ])('%s goes out at once, with a link to our own page', async (type, page) => {
    const to = address()
    const body = hook(type, to)
    const answer = await authEmail(signed('webhook', body))
    expect([answer.status, await answer.json()]).toEqual([200, {}])
    expect(loggedMail.map((mail) => mail.to)).toEqual([to])
    const words = `${loggedMail[0]?.html}${loggedMail[0]?.text}`
    expect(words).not.toContain('evil.example')
    expect(words).toContain(`${site}${page}#`)
    expect(words).toContain(body.email_data.token_hash)
    expect(emailState(to)).toBe('sent')
  })

  test('a changed address asks both, each with its own link', async () => {
    const [current, next] = [address(), address()]
    const body = hook('email_change', current, {
      user: { new_email: next },
      data: { token_hash: `for_new_address_${tag()}`, token_hash_new: `for_current_${tag()}` },
    })
    expect((await authEmail(signed('webhook', body))).status).toBe(200)
    const textFor = (to: string) => loggedMail.find((mail) => mail.to === to)?.text ?? ''
    expect(loggedMail).toHaveLength(2)
    expect(textFor(next)).toContain(body.email_data.token_hash)
    expect(textFor(current)).toContain(body.email_data.token_hash_new)
    expect(textFor(current)).not.toContain(body.email_data.token_hash)
  })

  test('a code to confirm that it is you', async () => {
    const to = address()
    expect((await authEmail(signed('webhook', hook('reauthentication', to)))).status).toBe(200)
    expect(loggedMail.map((mail) => mail.to)).toEqual([to])
    expect(loggedMail[0]?.text).toContain('code: 123456')
    expect(loggedMail[0]?.subject).not.toContain('123456')
  })

  test.each([
    ['password_changed_notification', 'password'],
    ['mfa_factor_enrolled_notification', 'app was added'],
    ['mfa_factor_unenrolled_notification', 'app was removed'],
    ['email_changed_notification', 'different email'],
  ])('%s warns the person, and the old address when it changed', async (type, words) => {
    const [now, before] = [address(), address()]
    const isMoved = type === 'email_changed_notification'
    const data = { token_hash: '', token: '', old_email: isMoved ? before : '' }
    expect((await authEmail(signed('webhook', hook(type, now, { data })))).status).toBe(200)
    expect(loggedMail.map((mail) => mail.to)).toEqual([isMoved ? before : now])
    expect(loggedMail[0]?.text).toContain(words)
    expect(loggedMail[0]?.text).toContain(`${site}/contact`)
  })

  test('a kind that we do not use is logged by its name', async () => {
    printed.length = 0
    const answer = await authEmail(signed('webhook', hook('magiclink', address())))
    expect(answer.status).toBe(500)
    expect(printed.join()).toContain('"type":"magiclink"')
    expect(loggedMail).toHaveLength(0)
  })

  test('a retry has a new ID and the same body, and sends nothing more', async () => {
    const body = hook('recovery', address())
    for (let i = 0; i < 3; i++) {
      expect((await authEmail(signed('webhook', body))).status).toBe(200)
    }
    expect(loggedMail).toHaveLength(1)
  })

  test('without a clear answer the link stays good, and nobody has to wait long', async () => {
    const to = address()
    const body = hook('recovery', to)
    count.next = [{ state: 'unclear', note: 'Resend did not answer in time.' }]
    const first = await authEmail(signed('webhook', body))
    expect([first.status, await first.json()]).toEqual([200, {}])
    expect(count.limitMs).toBeLessThan(5_000)
    expect(emailState(to)).toBe('unknown')
    expect((await authEmail(signed('webhook', body))).status).toBe(200)
    expect(loggedMail).toHaveLength(0)
  })

  test('a clear "no" is an error, and the next try starts again', async () => {
    const to = address()
    const body = hook('recovery', to)
    count.next = [{ state: 'no_access', note: 'Resend answered 401' }]
    expect((await authEmail(signed('webhook', body))).status).toBe(500)
    expect((await authEmail(signed('webhook', body))).status).toBe(200)
    expect(loggedMail.map((mail) => mail.to)).toEqual([to])
  })

  test('nothing goes out for a forged, old or odd message', async () => {
    const to = address()
    const body = hook('recovery', to)
    const answers = [
      await authEmail(signed('webhook', body, { by: randomBytes(32) })),
      await authEmail(signed('webhook', body, { time: minutesAgo(6) })),
      await authEmail(signed('svix', body, { by: keys.hook })),
      await authEmail(signed('webhook', hook('magiclink', to))),
      await authEmail(signed('webhook', hook('recovery', `${to}, all@example.com`))),
      await authEmail(signed('webhook', hook('recovery', to, { data: { token_hash: '"><b>' } }))),
      await authEmail(signed('webhook', [])),
    ]
    expect(answers.map(({ status }) => status)).toEqual([401, 401, 401, 500, 500, 500, 500])
    expect(await answers[0]?.json()).toEqual({ error: 'no' })
    expect(loggedMail).toHaveLength(0)
    expect(emailState(to)).toBe('')
  })

  test('still go out when all other emails of the day are used up', async () => {
    Object.assign(dailyEmails, { all: 100_000, keptForAccounts: 100_000 })
    const place = makePlace(makeEvent().id)
    const event = await handlers['email.seat']?.({ registration: place.id }, false)
    expect(event).toMatchObject({ result: 'quota' })
    const to = address()
    expect((await authEmail(signed('webhook', hook('recovery', to)))).status).toBe(200)
    expect(loggedMail.map((mail) => mail.to)).toEqual([to])
  })
})

const minutesAhead = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString()

describe('what Resend tells us', () => {
  const event = (type: string, email: string, more: object = {}) => ({
    type,
    created_at: new Date().toISOString(),
    data: { email_id: email, to: ['someone@example.com'], subject: 'Private', ...more },
  })
  const saved = (id: string) =>
    sql(`select payload from private.webhook_events where delivery_id = '${id}'`)

  /** An email that arrived, as the log provider numbers it. */
  async function sentEmail() {
    const place = makePlace(makeEvent({ set: tomorrow }).id)
    await handlers['email.seat']?.({ registration: place.id }, false)
    return { ...place, providerId: `log-${loggedMail.at(-1)?.key}` }
  }

  const login = (to: string) => ({
    user: { email: to },
    email_data: { token_hash: `made_up_${tag()}`, email_action_type: 'recovery' },
  })

  const outcome = (to: string) =>
    sql(`select outcome from private.email_messages where address = '${to}' order by id`)
  const tell = (body: object, id = `${mine}-${tag()}`) =>
    resendWebhook(signed('svix', body, { id })).then((answer) => answer.status)

  test('news about a group email finds each person, and "stop" stops only groups', async () => {
    const [one, two] = [address(), address()]
    sql(`with g as (insert into private.email_groups (group_key, kind, step, broadcast_id)
        values ('news/${mine}/web', 'news', 'cleared', 'bc-${mine}') returning id)
      insert into private.email_messages (message_key, kind, address, content_hash, state, outcome, way, group_id)
      select '${mine}/' || a, 'news', a, '', 'sent', 'sent', 'group', g.id
      from g, unnest(array['${one}', '${two}']) a`)
    const about = (to: string) => ({ to: [to], broadcast_id: `bc-${mine}` })
    expect(await tell(event('email.delivered', `gm-${tag()}`, about(one.toUpperCase())))).toBe(200)
    const full = { ...about(two), bounce: { type: 'Transient', subType: 'MailboxFull' } }
    expect(await tell(event('email.bounced', `gm-${tag()}`, full))).toBe(200)
    expect([outcome(one), outcome(two)]).toEqual(['delivered', 'mailbox_full'])

    const contact = (unsubscribed: boolean) => ({
      type: 'contact.updated',
      created_at: new Date().toISOString(),
      data: { id: tag(), email: one, unsubscribed },
    })
    const stops = () => sql(`select count(*) from private.group_stops where address = '${one}'`)
    expect(await tell(contact(true))).toBe(200)
    expect(stops()).toBe('1')
    // They leave the list of people who want news too, so no import brings them back.
    const person = contactId(one)
    const left = `from private.contacts_left where person = '${person}'`
    expect(sql(`select count(*) ${left}`)).toBe('1')
    sql(`delete ${left}`)
    // Our own import can say "false". That must not bring somebody back.
    expect(await tell(contact(false))).toBe(200)
    expect(stops()).toBe('1')
    expect(sql(`select count(*) from private.email_suppressions where address = '${one}'`)).toBe(
      '0',
    )
  })

  test.each([
    ['email.bounced', 'bounce', { bounce: { type: 'Permanent', message: 'No such person' } }, 0],
    ['email.complained', 'complaint', {}, 1],
  ])('%s blocks the address for later emails', async (...row) => {
    const [type, reason, more, logins] = row
    const place = await sentEmail()
    const id = `${mine}-${tag()}`
    const body = event(type, place.providerId, more)
    expect([await tell(body, id), await tell(body, id)]).toEqual([200, 200])
    expect(saved(id)).toContain(place.providerId)
    expect(saved(id)).not.toMatch(/@|Private|No such person/)
    expect(emailState(place.email)).toBe('bounced')
    expect(outcome(place.email)).toBe(reason === 'bounce' ? 'wrong_address' : 'delivered')
    expect(
      sql(`select reason from private.email_suppressions where address = '${place.email}'`),
    ).toBe(reason)

    printed.length = 0
    const before = loggedMail.length
    const later = await handlers['email.reminder']?.(reminderFor(place.id), false)
    expect(later).toEqual({ result: 'done', note: 'This address is blocked.' })
    expect(loggedMail).toHaveLength(before)
    expect(printed.join()).toContain('"action":"email.blocked","kind":"reminder"')
    expect(printed.join()).not.toContain('@')

    expect((await authEmail(signed('webhook', login(place.email)))).status).toBe(200)
    expect(loggedMail).toHaveLength(before + logins)
  })

  test.each([
    ['email.delivered', {}, 'delivered'],
    ['email.delivery_delayed', {}, 'sent'],
    ['email.bounced', { bounce: { type: 'Transient', subType: 'MailboxFull' } }, 'mailbox_full'],
    ['email.bounced', { bounce: { type: 'Transient', subType: 'ContentRejected' } }, 'refused'],
    ['email.bounced', { bounce: { type: 'Undetermined', subType: 'Undetermined' } }, 'refused'],
    ['email.suppressed', {}, 'refused'],
    ['email.failed', { failed: { reason: 'reached_daily_quota' } }, 'failed'],
    ['email.opened', {}, 'sent'],
  ])('%s %j is "%s", and blocks nobody', async (type, more, words) => {
    const place = await sentEmail()
    printed.length = 0
    expect(await tell(event(type, place.providerId, more))).toBe(200)
    expect(outcome(place.email)).toBe(words)
    expect(printed.join().includes('reached_daily_quota')).toBe(type === 'email.failed')
    const blocked = sql(
      `select count(*) from private.email_suppressions where address = '${place.email}'`,
    )
    expect(blocked).toBe('0')
  })

  test('older news never replaces newer news, in whatever order it comes', async () => {
    const place = await sentEmail()
    const at = (minute: number) => ({ created_at: minutesAhead(minute) })
    const full = { bounce: { type: 'Transient', subType: 'MailboxFull' } }
    await tell({ ...event('email.delivered', place.providerId), ...at(5) })
    await tell({ ...event('email.bounced', place.providerId, full), ...at(2) })
    await tell({ ...event('email.sent', place.providerId), ...at(9) })
    expect(outcome(place.email)).toBe('delivered')
  })

  test('news that is faster than the answer of Resend waits, and a stranger ends quietly', async () => {
    const id = `${mine}-${tag()}`
    const provider = `made-up-${tag()}`
    expect(await tell(event('email.delivered', provider), id)).toBe(200)
    const again = (lastTry: boolean) =>
      handlers['webhook.resend']?.({ source: 'resend', delivery_id: id }, lastTry)
    expect(await again(false)).toMatchObject({ result: 'retry' })
    expect(await again(true)).toMatchObject({ result: 'done' })
    const place = await sentEmail()
    sql(
      `update private.email_messages set provider_id = '${provider}' where address = '${place.email}'`,
    )
    expect(await again(false)).toEqual({ result: 'done' })
    expect(outcome(place.email)).toBe('delivered')
  })

  test('forged, old and unimportant messages save nothing', async () => {
    const bounce = event('email.bounced', 'log-x', { bounce: { type: 'Permanent' } })
    const cases: [object, Signed, number][] = [
      [bounce, { by: randomBytes(32) }, 401],
      [bounce, { time: minutesAgo(6) }, 401],
      [bounce, { time: minutesAgo(-6) }, 401],
      [event('email.opened', 'log-x'), {}, 200],
      [event('constructor', 'log-x'), {}, 200],
      [{ type: 'email.bounced' }, {}, 200],
    ]
    for (const [body, how, status] of cases) {
      const id = `${mine}-${tag()}`
      expect((await resendWebhook(signed('svix', body, { ...how, id }))).status).toBe(status)
      expect(saved(id)).toBe('')
    }
  })
})

test('a route whose secret is not set does not exist', async () => {
  const { AUTH_EMAIL_HOOK_SECRET, RESEND_WEBHOOK_SECRET } = env
  Object.assign(env, { AUTH_EMAIL_HOOK_SECRET: undefined, RESEND_WEBHOOK_SECRET: undefined })
  try {
    expect((await authEmail(signed('webhook', {}))).status).toBe(404)
    expect((await resendWebhook(signed('svix', {}))).status).toBe(404)
  } finally {
    Object.assign(env, { AUTH_EMAIL_HOOK_SECRET, RESEND_WEBHOOK_SECRET })
  }
})

describe('every kind of email', () => {
  const run = (kind: string, payload: object) => handlers[kind]?.(payload, false)
  const linkIn = (text: string, page: string) =>
    linkValues(new RegExp(`${page}(#\\S+)`).exec(text)?.[1] ?? '')

  test.each([
    ['email.seat', 'seat', 'Your seat is saved'],
    ['email.free_seat', 'seat', 'seat'],
    ['email.waiting', 'waiting', 'waiting list'],
    ['email.event_changed', 'waiting', 'Changed'],
    ['email.reminder', 'seat', 'Tomorrow, '],
  ])('%s has a link that gives up exactly this place', async (kind, state, words) => {
    const place = makePlace(makeEvent({ set: tomorrow }).id, { state })
    const payload = kind === 'email.reminder' ? reminderFor(place.id) : { registration: place.id }
    expect(await run(kind, payload)).toEqual({ result: 'done' })
    expect(loggedMail.map(({ to }) => to)).toEqual([place.email])
    expect(`${loggedMail[0]?.subject} ${loggedMail[0]?.text}`).toContain(words)
    const { id, version, code } = linkIn(loggedMail[0]?.text ?? '', '/cancel-seat')
    expect(id).toBe(place.publicId)
    expect(isLinkCode('cancel-seat', { id, version }, code)).toBe(true)
  })

  test('what staff wrote goes to people of the event, also after it was taken back', async () => {
    const { id: event } = makeEvent({ set: { state: `'draft'`, title: `'Soldering night'` } })
    const letter = Number(
      sql(`insert into public.event_letters (request_id, event_id, audience, subject, body)
        values (gen_random_uuid(), ${event}, 'everyone', 'No event this week', 'The lab is closed.')
        returning id`),
    )
    const place = makePlace(event)
    const payload = { registration: place.id, letter }
    expect(await run('email.event_letter', payload)).toEqual({ result: 'done' })
    expect(await run('email.event_letter', payload)).toEqual({ result: 'done' })
    expect(loggedMail.map(({ to, subject }) => [to, subject])).toEqual([
      [place.email, 'No event this week'],
    ])
    expect(loggedMail[0]?.text).toContain('The lab is closed.')
    expect(loggedMail[0]?.text).toContain('Soldering night')
    expect(loggedMail[0]?.text).not.toContain('/events/')
    const left = makePlace(event, { state: 'cancelled' })
    await run('email.event_letter', { registration: left.id, letter })
    expect(loggedMail).toHaveLength(1)
  })

  test('joining is open: only for people still on the list, with a way off it', async () => {
    const to = address()
    const [turn, person] = sql(
      `insert into public.join_waiting_list (email) values ('${to}') returning turn_id, public_id`,
    ).split('|')
    const isOpen = answerFor('join_tell', [{ email: to, public_id: person }])
    expect(await run('email.joining_open', { turn })).toEqual({ result: 'done' })
    expect(loggedMail.map((mail) => mail.to)).toEqual([to])
    const { id, version, code } = linkIn(loggedMail[0]?.text ?? '', '/join/leave')
    expect(id).toBe(person)
    expect(isLinkCode('leave-joining-list', { id, version }, code)).toBe(true)
    isOpen.mockRestore()
    sql(`delete from public.join_waiting_list where email = '${to}'`)
    expect(await run('email.joining_open', { turn })).toMatchObject({ result: 'done' })
    expect(loggedMail).toHaveLength(1)
  })

  test('answers to a join request and to a message go to who asked', async () => {
    const [asked, wrote] = [address(), address()]
    const join = Number(
      sql(`insert into public.join_requests (name, email, state, reply)
        values ('Test Person', '${asked}', 'accepted', '') returning id`),
    )
    const message = Number(
      sql(`insert into public.messages (name, email, body, reply)
        values ('Test Person', '${wrote}', 'Hi', 'Yes, <b>come</b>.') returning id`),
    )
    expect(await run('email.join_answer', { join_request: join })).toEqual({ result: 'done' })
    expect(await run('email.message_reply', { message })).toEqual({ result: 'done' })
    expect(loggedMail.map(({ to }) => to)).toEqual([asked, wrote])
    expect(loggedMail[1]?.html).toContain('Yes, &lt;b&gt;come&lt;/b&gt;.')
  })

  test('who asked for access gets the answer that stands now, and nobody else', async () => {
    const [liked, declined, waiting] = [
      await makePerson('maintainer'),
      await makePerson(null, 'disabled'),
      await makePerson(null),
    ]
    for (const { id } of [liked, declined, waiting]) {
      expect(await run('email.access_answer', { user: id })).toMatchObject({ result: 'done' })
    }
    expect(await run('email.access_answer', { user: randomUUID() })).toMatchObject({
      result: 'done',
    })
    expect(loggedMail.map(({ to }) => to)).toEqual([liked.email, declined.email])
    expect(loggedMail[0]?.text).toMatch(/Your role:?\s+Maintainer/)
    expect(loggedMail[0]?.text).toContain(`${site}/login`)
    expect(loggedMail[1]?.text).toContain('did not accept it')
    expect(loggedMail[1]?.text).not.toContain('/login')
  })

  test('a name with HTML and line breaks from the database stays harmless', async () => {
    const name = '<img src=x onerror=alert(1)>\r\nBcc: all@example.com'
    const title = `'<script>alert(1)</script>' || chr(13) || chr(10) || 'Bcc: all@example.com'`
    const place = makePlace(makeEvent({ set: { title } }).id, { name })
    await run('email.seat', { registration: place.id })
    const [mail] = loggedMail
    expect(mail?.to).toBe(place.email)
    expect(mail?.html).not.toMatch(/<img src=x|<script/)
    expect(mail?.html).toContain('&lt;img src=x onerror=alert(1)&gt;')
    expect(mail?.subject).not.toMatch(/\p{Cc}/u)
    expect(mail?.text).not.toMatch(/^Bcc:/m)
  })

  test('two calls at the same moment with one key are one email', async () => {
    const content = { subject: 'Hello', html: '<p>Hello</p>', text: 'Hello' }
    const mail = { key: `account/${mine}/${tag()}`, kind: 'account', to: address(), content }
    await Promise.all([sendEmail(mail), sendEmail(mail), sendEmail(mail)])
    expect(loggedMail).toHaveLength(1)
    expect(emailState(mail.to)).toBe('sent')
  })
})

test('the log names the kind and the key, never a person, their words or a code', () => {
  const words = printed.join('\n')
  expect(words).toContain('"action":"email.log"')
  expect(words).not.toMatch(/@|Test Person|code=|token|whsec|made_up_|Hello|123456/)
})
