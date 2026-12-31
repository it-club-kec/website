import '../support/request'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { GET, POST } from '@/app/api/contacts/leave/route'
import {
  addPerson,
  changePerson,
  deletePerson,
  downloadList,
  findPeople,
  importPeople,
  knownPeople,
  leaveNews,
  previewInvitation,
  sendInvitation,
  testInvitation,
  waitingName,
  wantNewsAgain,
} from '@/features/contacts/actions'
import { addFromTick } from '@/features/contacts/add-from-tick'
import {
  alreadyInvited,
  contactById,
  contactCounts,
  contactList,
  eventsToInvite,
} from '@/features/contacts/queries'
import { registerForEvent } from '@/features/registration/actions'
import { registerTeam } from '@/features/dristi/actions'
import { askToJoin } from '@/features/joining/actions'
import { adminDb } from '@/lib/db/admin'
import { leaveContacts } from '@/lib/db/contacts'
import type { Mail } from '@/lib/email/provider'
import { dailyEmails } from '@/lib/email/send'
import { handlers } from '@/lib/jobs/handlers'
import { linkValues } from '@/lib/link-values'
import { contactId, leaveContactsLink, newsAgainLink, oneClickLeaveLink } from '@/lib/links'
import { elsewhere, logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { address, giveBackQuota, makeEvent, mine, removeMine } from '../support/registrations'
import { browser, newAddress } from '../support/request'
import { startFakeResend } from '../support/fake-resend'
import { answerFor } from '../support/server'

const [mails, sent] = vi.hoisted(() => [[] as Mail[], { count: 0 }])
vi.mock('@/lib/email/provider', async (load) => ({
  ...(await load<typeof import('@/lib/email/provider')>()),
  deliver: async (mail: Mail) => {
    mails.push(mail)
    sent.count += 1
    return { state: 'sent', id: crypto.randomUUID() }
  },
}))

const service = vi.hoisted(() => ({ groups: {} as object }))
vi.mock('@/lib/email/group-service', async (load) => ({
  ...(await load<typeof import('@/lib/email/group-service')>()),
  groupService: service.groups,
}))
let resend: Awaited<ReturnType<typeof startFakeResend>>

let staff: Awaited<ReturnType<typeof makePerson>>
let session: Map<string, string>
const ids: string[] = []
const letters: string[] = []
const email = () => {
  const made = address()
  ids.push(contactId(made))
  return made
}
const row = (of: string) => {
  const found = sql(`select row_to_json(c) from private.contacts c where email = '${of}'`)
  return found ? JSON.parse(found) : null
}
const hasLeft = (of: string) =>
  sql(`select count(*) from private.contacts_left where person = '${contactId(of)}'`) === '1'
const nobody = { name: 'Test Person', phone: '', college: '', class: '' }
/** Without the limit of an import, which this file would reach. */
const tickBox = (of: string) =>
  addFromTick(
    adminDb,
    { name: 'Test Person', email: of, news: true },
    { source: 'form', note: 'Join' },
  )
const bring = (...people: { email: string; phone?: string }[]) =>
  importPeople({
    agreed: true,
    from: 'people.csv',
    people: people.map((p) => ({ ...nobody, ...p })),
  })

beforeAll(async () => {
  resend = await startFakeResend()
  const { resendGroups } = await import('@/lib/email/group-service')
  const url = resend.url.replace('/emails', '')
  Object.assign(service.groups, resendGroups({ apiKey: 'made-up', url, limitMs: 1000 }))
  staff = await makePerson('maintainer')
  sql(`update public.staff_accounts set rights = '{contacts}' where user_id = '${staff.id}'`)
  await logInWithApp(staff)
  session = new Map(browser.cookies)
  Object.assign(dailyEmails, { all: 100_000, bulk: 100_000 })
}, 60_000)
beforeEach(() => {
  mails.length = 0
  browser.address = newAddress()
  browser.cookies.clear()
  for (const [name, value] of session) browser.cookies.set(name, value)
})
afterAll(() => {
  resend?.stop()
  const groups = `select id from private.email_groups where group_key = any
    ('{${letters.map((id) => `invitation/${id}`).join()}}')`
  sql(`delete from private.jobs where kind = 'email.group_clear'
    and payload ->> 'group' in (select id::text from (${groups}) g)`)
  const old = sql(`select coalesce(string_agg(id::text, ','), '0') from (${groups}) g`)
  removeMine()
  sql(`delete from private.email_groups where id in (${old})`)
  if (ids.length) {
    sql(`delete from private.contacts_left where person in (${ids.map((id) => `'${id}'`).join()})`)
  }
  sql(`delete from private.email_messages where address = '${staff.email}'`)
  giveBackQuota(sent.count, sent.count)
  removePeople()
})

test('nobody without the right and the second step gets anything', async () => {
  const there = email()
  await bring({ email: there })
  const { id } = row(there)
  const onlyPassword = await makePerson('maintainer')
  sql(`update public.staff_accounts set rights = '{contacts}' where user_id = '${onlyPassword.id}'`)
  const callers = [
    [null, 'login'],
    [await makePerson('writer'), 'not_allowed'],
    [await makePerson('maintainer'), 'not_allowed'],
    [onlyPassword, 'second_step'],
  ] as const
  const event = makeEvent().id
  const letter = { event, subject: 'Hi', words: 'Come' }
  for (const [caller, problem] of callers) {
    browser.cookies.clear()
    if (caller) await (problem === 'second_step' ? logIn : logInWithApp)(caller)
    for (const answer of [
      await addPerson({ ...nobody, email: address(), interests: [], agreed: true }),
      await knownPeople({ emails: [there] }),
      await bring({ email: address() }),
      await changePerson({ ...nobody, id, version: 1, interests: [] }),
      await deletePerson({ id, keepOut: false }),
      await downloadList({ password: caller?.password ?? 'x' }),
      await findPeople({ show: 'all', words: there }),
      await previewInvitation(letter),
      await testInvitation(letter),
      await sendInvitation({ ...letter, requestId: crypto.randomUUID(), to: 'all', people: 1 }),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
  }
  expect(row(there).name).toBe('Test Person')
}, 60_000)

describe('how people get in', () => {
  test('the box in the form to join, only when it is ticked', async () => {
    const open = answerFor('join_request', 'saved')
    const form = {
      name: 'Test Person',
      phone: '9812345678',
      semester: '3' as const,
      message: '',
      interests: [],
    }
    const [yes, no] = [email(), email()]
    expect(await askToJoin({ ...form, email: no, news: false })).toMatchObject({ ok: true })
    expect(
      await askToJoin({
        ...form,
        email: yes,
        news: true,
        newsPhone: '98 0000 0000',
        newsCollege: 'kec',
        newsInterests: ['ctf'],
      }),
    ).toMatchObject({ ok: true })
    open.mockRestore()
    expect(row(no)).toBeNull()
    expect(row(yes)).toMatchObject({
      phone: '9800000000',
      college: 'KEC',
      class: 'Semester 3',
      interests: ['ctf'],
      source: 'form',
      source_note: 'Join the club',
      added_by: null,
    })
  })

  test('a broken contact list never stops a sign-up', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    const broken = vi.spyOn(adminDb, 'rpc').mockRejectedValue(new Error('down'))
    const person = { name: 'Test Person', email: address(), news: true }
    await expect(
      addFromTick(adminDb, person, { source: 'form', note: '' }),
    ).resolves.toBeUndefined()
    expect(JSON.stringify(quiet.mock.calls)).not.toContain(mine)
    broken.mockRestore()
    quiet.mockRestore()
  })

  test('the form of a team refuses a wrong phone and saves no team', async () => {
    const answer = await registerTeam({
      requestId: crypto.randomUUID(),
      event: 'made-up',
      team: 'Made up',
      name: 'Test Person',
      email: address(),
      others: '',
      rules: true,
      news: true,
      newsPhone: 'none',
    })
    expect(answer).toMatchObject({ ok: false, problem: 'invalid' })
    expect(!answer.ok && Object.keys(answer.fields ?? {})).toEqual(['newsPhone'])
  })

  test('an import adds, fills up and never overwrites', async () => {
    const [first, second] = [email(), email()]
    await bring({ email: first, phone: '9800000001' })
    const answer = await bring({ email: first, phone: '9800000002' }, { email: second })
    expect(answer).toMatchObject({ ok: true, data: { added: 1, filled: 0, same: 1, gone: 0 } })
    expect(row(first)).toMatchObject({ phone: '9800000001', source: 'import', added_by: staff.id })
    const known = await knownPeople({ emails: [first, second, address()] })
    expect(known).toMatchObject({ ok: true, data: { left: [] } })
    expect(known.ok && known.data.there.sort()).toEqual([first, second].sort())
  })
})

describe('leaving', () => {
  test('one press in the email, and no import or hand brings the person back', async () => {
    const [there, other] = [email(), email()]
    await bring({ email: there }, { email: other })
    const link = linkValues(new URL(leaveContactsLink(contactId(there))).hash)
    await elsewhere(async () => {
      const { code } = linkValues(new URL(leaveContactsLink(contactId(other))).hash)
      expect(await leaveNews({ ...link, code })).toMatchObject({ ok: false, problem: 'refused' })
      for (let i = 0; i < 2; i++) expect(await leaveNews(link)).toMatchObject({ ok: true })
    })
    expect(row(there)).toBeNull()
    expect(row(other)).not.toBeNull()
    expect(await bring({ email: there })).toMatchObject({ data: { added: 0, gone: 1 } })
    expect(await addPerson({ ...nobody, email: there, interests: [], agreed: true })).toMatchObject(
      { ok: false, fields: { email: expect.stringContaining('left the list') } },
    )
  })

  test('who left comes back only with the button in our email', async () => {
    const [there, never] = [email(), email()]
    const oldLink = linkValues(new URL(leaveContactsLink(contactId(there))).hash)
    const tick = (of: string) =>
      addFromTick(
        adminDb,
        {
          name: 'Typed by a stranger',
          email: of,
          news: true,
          newsPhone: '9800000009',
          newsCollege: 'Made up',
        },
        { source: 'event', note: 'Ev' },
      )
    await bring({ email: there })
    expect(await leaveNews(oldLink)).toMatchObject({ ok: true })
    expect(await tick(there)).toBe(await tick(never))
    await tick(there)
    expect(row(there)).toBeNull()
    expect(hasLeft(there)).toBe(true)
    const questions = sql(
      `select id from private.contact_returns where person = '${contactId(there)}'`,
    )
    expect(questions).toMatch(/^\d+$/)
    const question = Number(questions)

    const work = () => handlers['email.news_again']!({ return: question }, false)
    expect(await work()).toEqual({ result: 'done' })
    expect(await work()).toEqual({ result: 'done' })
    expect(mails).toHaveLength(1)
    const link = newsAgainLink(contactId(there), question)
    expect(mails[0]).toMatchObject({ to: there, text: expect.stringContaining(link) })
    expect(mails[0]?.html).not.toContain('stranger')

    const yes = linkValues(new URL(link).hash)
    expect(await wantNewsAgain({ ...yes, code: oldLink.code })).toMatchObject({ ok: false })
    expect(await wantNewsAgain({ ...yes, version: question + 1 })).toMatchObject({ ok: false })
    expect(row(there)).toBeNull()
    // They had stopped our emails to groups too. Their yes ends that here and at Resend.
    sql(
      `insert into private.group_stops (address, at) values ('${there}', now() - interval '1 hour')`,
    )
    resend.contacts.set(there, { name: 'Test', unsubscribed: true })
    expect(await waitingName({ ...yes, code: oldLink.code })).toMatchObject({
      data: { name: null },
    })
    expect(await waitingName(yes)).toMatchObject({ data: { name: 'Typed by a stranger' } })
    expect(row(there)).toBeNull()
    for (let i = 0; i < 2; i++) expect(await wantNewsAgain(yes)).toMatchObject({ ok: true })
    expect(sql(`select count(*) from private.group_stops where address = '${there}'`)).toBe('0')
    expect(resend.contacts.has(there)).toBe(false)
    expect(row(there)).toMatchObject({ source: 'event', added_by: null, phone: '', college: '' })
    expect(hasLeft(there)).toBe(false)

    // The link in the oldest email still takes them off, and the yes of before counts no more.
    expect(await leaveNews(oldLink)).toMatchObject({ ok: true })
    expect(row(there)).toBeNull()
    expect(await wantNewsAgain(yes)).toMatchObject({ ok: false, problem: 'refused' })
    sql(
      `delete from private.jobs where kind = 'email.news_again' and payload ->> 'return' = '${question}'`,
    )
  }, 180_000)

  test('the button of a mail program', async () => {
    const there = email()
    await bring({ email: there })
    const url = oneClickLeaveLink(contactId(there))
    const wrong = await POST(new Request(url.replace(/code=./, 'code=~'), { method: 'POST' }))
    expect(wrong.status).toBe(400)
    const opened = GET(new Request(url))
    expect(opened.status).toBe(303)
    expect(opened.headers.get('location')).toBe(leaveContactsLink(contactId(there)))
    expect(row(there)).not.toBeNull()
    const body = 'List-Unsubscribe=One-Click'
    for (let i = 0; i < 2; i++) {
      expect((await POST(new Request(url, { method: 'POST', body }))).status).toBe(200)
    }
    expect(row(there)).toBeNull()
    expect(hasLeft(there)).toBe(true)
  })

  test('the way for the email service', async () => {
    const there = email()
    await bring({ email: there })
    await leaveContacts(there.toUpperCase())
    expect(row(there)).toBeNull()
  })
})

test('the search looks inside the filter and gives the words back', async () => {
  const there = email()
  await bring({ email: there })
  expect(await findPeople({ show: 'all', words: ` ${there} ` })).toMatchObject({
    ok: true,
    data: { words: there, total: 1, people: [{ email: there }] },
  })
  expect(await findPeople({ show: 'kec', words: there })).toMatchObject({ data: { total: 0 } })
  expect(await findPeople({ show: 'all', words: ' ' })).toMatchObject({ problem: 'invalid' })
})

test('staff see, change, download and delete', async () => {
  const there = email()
  await bring({ email: there })
  const [listed] = (await contactList('all', there, 1)).people
  const id = listed!.id
  expect(await contactById(id)).toMatchObject({ email: there, added_by: 'Test Person' })
  expect((await contactCounts()).all.people).toBeGreaterThan(0)

  const values = {
    ...nobody,
    id,
    name: '=1+1 Person',
    college: 'k.e.c.',
    interests: ['games' as const],
  }
  expect(await changePerson({ ...values, version: 9 })).toMatchObject({ problem: 'changed' })
  expect(await changePerson({ ...values, version: 1 })).toMatchObject({ ok: true })
  expect(row(there)).toMatchObject({ college: 'KEC', interests: ['games'], version: 2 })

  expect(await downloadList({ password: 'wrong' })).toMatchObject({ ok: false })
  const file = await downloadList({ password: staff.password })
  expect(file.ok && file.data.text).toContain(`"'=1+1 Person","${there}"`)
  const lines = `select action from private.activity where actor = '${staff.id}' and action = 'contacts_download'`
  expect(sql(lines)).toBe('contacts_download')

  expect(await deletePerson({ id, keepOut: true })).toMatchObject({ ok: true })
  expect(row(there)).toBeNull()
  expect(hasLeft(there)).toBe(true)
}, 30_000)

test('the box at the sign-up for an event', async () => {
  const { slug } = makeEvent({ seats: 5 })
  const [yes, no] = [email(), email()]
  const form = (of: string, more = {}) => {
    newAddress()
    const requestId = crypto.randomUUID()
    return registerForEvent({ requestId, event: slug, name: 'Test Person', email: of, ...more })
  }
  expect(await form(no)).toMatchObject({ ok: true, data: { result: 'seat' } })
  expect(await form(yes, { news: true, newsInterests: ['ctf'] })).toMatchObject({ ok: true })
  expect(row(no)).toBeNull()
  expect(row(yes)).toMatchObject({ source: 'event', source_note: slug, interests: ['ctf'] })
})

test('an invitation: looked at, tried, sent once to each person, and not to who left', async () => {
  const people = [email(), email(), email()]
  for (const one of people) await tickBox(one)
  // Only for this test, so nobody else on this database is in the group.
  sql(
    `update private.contacts set college = 'zz' where email in (${people.map((p) => `'${p}'`).join()})`,
  )
  const { id, slug } = makeEvent({ set: { kind: `'hackathon'` } })
  const letter = { event: id, subject: 'Come and build', words: 'Bring <b>one</b> idea.' }

  const seen = await previewInvitation(letter)
  expect(seen.ok && seen.data.html).toContain('Bring &lt;b&gt;one&lt;/b&gt; idea.')
  expect(await testInvitation(letter)).toMatchObject({ ok: true, data: { email: staff.email } })
  expect(mails.map(({ to }) => to)).toEqual([staff.email])
  expect(mails[0]?.html).not.toContain('code=')

  const count = (await contactCounts()).other.canGet
  const send = { ...letter, requestId: crypto.randomUUID(), to: 'other' as const }
  expect(await sendInvitation({ ...send, people: count + 1 })).toMatchObject({
    ok: false,
    message: expect.stringContaining('The list changed'),
  })
  for (let i = 0; i < 2; i++) {
    expect(await sendInvitation({ ...send, people: count })).toMatchObject({
      data: { people: count },
    })
  }
  const made = sql(`select id from private.contact_letters where event_id = ${id}`)
  expect(made).toMatch(/^\d+$/)
  letters.push(made)

  await leaveContacts(people[0]!)
  mails.length = 0
  const work = () => handlers['email.invitation']!({ letter: Number(made) }, false)
  const finish = async (run = work) => {
    for (let turn = 0; turn < 5; turn++) {
      const outcome = await run()
      if (outcome.result !== 'soon') return outcome
    }
  }
  expect(await finish()).toEqual({ result: 'done' })
  expect(await finish()).toMatchObject({ result: 'done' })
  const ours = resend.groupMail.filter(({ to }) => people.includes(to))
  expect(ours.map(({ to }) => to).sort()).toEqual(people.slice(1).sort())
  expect(ours[0]).toMatchObject({
    subject: 'Come and build',
    text: expect.stringContaining(`/events/${slug}`),
  })
  expect(mails).toEqual([])

  // When the group does not work, each person gets it alone, with their own two links to leave.
  const late = email()
  await tickBox(late)
  sql(`insert into private.contact_letter_people (letter_id, contact_id)
    select ${made}, id from private.contacts where email = '${late}'`)
  sql(`update private.email_groups set step = 'dropped' where group_key = 'invitation/${made}'`)
  expect(await finish()).toMatchObject({ result: 'done' })
  expect(mails.map(({ to }) => to)).toEqual([late])
  const person = contactId(late)
  expect(mails[0]).toMatchObject({
    headers: {
      'List-Unsubscribe': `<${oneClickLeaveLink(person)}>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    },
  })
  expect(mails[0]?.text).toContain(leaveContactsLink(person))

  const invited = await alreadyInvited([id])
  expect(invited[id]?.other).toBeGreaterThan(1)
  expect(
    await sendInvitation({ ...send, requestId: crypto.randomUUID(), people: count }),
  ).toMatchObject({ ok: false, problem: 'refused' })

  // The event moves to a later day: the letter does not end at the old start.
  sql(
    `update public.events set starts_at = starts_at + interval '9 days', ends_at = ends_at + interval '9 days' where id = ${id}`,
  )
  expect(
    sql(`select expires_at is null from private.jobs where idempotency_key = 'invitation/${made}'`),
  ).toBe('t')

  await tickBox(email())
  sql(`update private.contact_letter_people set sent_at = null where letter_id = ${made}`)
  sql(`update public.events set cancelled_at = now() where id = ${id}`)
  mails.length = 0
  expect(await work()).toMatchObject({ result: 'done', note: expect.stringContaining('cancelled') })
  expect(mails).toEqual([])
  expect((await eventsToInvite()).map((event) => event.id)).not.toContain(id)
  expect(await previewInvitation(letter)).toMatchObject({ ok: false, problem: 'refused' })
}, 180_000)
