import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { GET as filesRoute } from '@/app/api/certificates/[group]/route'
import { POST as fileRoute } from '@/app/api/certificates/file/route'
import * as made from '@/features/certificates/actions'
import { certificateOfLink, checkCertificate } from '@/features/certificates/public-actions'
import {
  mailboxRest,
  groupById,
  hashOf,
  peopleOfGroup,
  signers,
} from '@/features/certificates/queries'
import * as send from '@/features/certificates/send-actions'
import * as signature from '@/features/certificates/signature-actions'
import type { ActionResult } from '@/lib/action-result'
import { adminDb } from '@/lib/db/admin'
import { sessionDb } from '@/lib/db/session'
import { sendingWay } from '@/lib/email/send'
import { handlers } from '@/lib/jobs/handlers'
import { certificateLink } from '@/lib/links'
import { linkValues } from '@/lib/link-values'
import { openSignature } from '@/lib/storage/signatures'
import { checkIn, removeGroups, removeSignatures, samplePicture } from '../support/certificates'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import {
  address,
  giveBackQuota,
  makeEvent,
  makePlace,
  mine,
  removeMine,
} from '../support/registrations'
import { browser, newAddress } from '../support/request'

vi.mock('@/lib/email/mailbox', () => ({
  clubMailbox: () => 'Gmail',
}))

const said: string[] = []
for (const method of ['log', 'info', 'warn', 'error'] as const) {
  vi.spyOn(console, method).mockImplementation((...words) => void said.push(words.join(' ')))
}

const admin = await makePerson('admin')
const cookies = new Map<string, string>()
const used = { emails: 0 }

beforeAll(async () => {
  await logInWithApp(admin)
  for (const [name, value] of browser.cookies) cookies.set(name, value)
}, 30_000)
beforeEach(() => {
  browser.cookies.clear()
  for (const [name, value] of cookies) browser.cookies.set(name, value)
  browser.address = newAddress()
})
afterAll(async () => {
  removeGroups()
  const files = removeSignatures()
  if (files.length) await adminDb.storage.from('signatures').remove(files)
  giveBackQuota(used.emails, used.emails)
  removeMine()
  removePeople()
})

const ok = <Data>(answer: ActionResult<Data>) => {
  if (!answer.ok) throw new Error(`${answer.message} ${JSON.stringify(answer.fields ?? {})}`)
  return answer.data
}
const paper = {
  design: 'workshop' as const,
  title: `Python ${mine}`,
  date: '2027-02-14',
  length: '3 hours',
  sentence: 'for finishing a workshop.',
}
const details = {
  ...paper,
  kind: 'other' as const,
  event: '',
  label: '',
  projectUrl: '',
  signatures: [] as string[],
}
const newGroup = async (more: Partial<typeof details> = {}) =>
  ok(await made.saveGroup({ ...details, ...more })).id
const add = (group: number, people: { name: string; email: string }[], requestId = randomUUID()) =>
  made.addNames({ group, requestId, people })
const now = async (id: number) => (await groupById(id))!

async function addSigner(name = 'Sample Signer') {
  const title = `Sample ${mine} ${randomUUID().slice(0, 6)}`
  ok(
    await signature.addSigner({
      name,
      title,
      file: await samplePicture(),
      agreed: true,
      password: admin.password,
    }),
  )
  return (await signers()).find((one) => one.title === title)!.id
}

let known: Promise<number> | undefined
/** A group as it is after a test that looks right. */
async function readyGroup(names = ['Asha Example', 'सीता उदाहरण']) {
  // Each new signature needs the password, and that is limited too.
  const signer = await (known ??= addSigner())
  const id = await newGroup({ signatures: [String(signer)] })
  ok(
    await add(
      id,
      names.map((name) => ({ name, email: address() })),
    ),
  )
  // One test below sends a real test. Here it would only use up the emails of the day.
  sql(
    `update public.certificate_batches set tested_version = version, accepted_version = version,
      subject = 'Your certificate', message = 'Well done, {person_name}.' where id = ${id}`,
  )
  sql(
    `update public.certificate_batches set tested_version = version, accepted_version = version where id = ${id}`,
  )
  return { id, signer }
}
const approveNow = async (group: number, more: object = {}) =>
  send.approve({
    group,
    hash: await hashOf(group),
    send: true,
    password: admin.password,
    ...more,
  })
const approvalOf = (group: number) =>
  sql(
    `select id from private.signature_approvals where batch_id = ${group} order by approved_at desc limit 1`,
  )
const make = (approval: string) => handlers['certificates.make']!({ approval }, false)

describe('a group before its approval', () => {
  test('takes who was at the door, and the others only when asked', async () => {
    const event = makeEvent({ set: { state: `'published'` } })
    const [came] = [makePlace(event.id, { name: 'Came Example' }), makePlace(event.id)]
    checkIn(came!.id)
    const id = await newGroup({ kind: 'event' as never, event: String(event.id) })
    expect(ok(await made.addCheckedIn({ group: id, all: false }))).toEqual({ added: 1 })
    expect(ok(await made.addCheckedIn({ group: id, all: false }))).toEqual({ added: 0 })
    expect(ok(await made.addCheckedIn({ group: id, all: true }))).toEqual({ added: 1 })
  })

  test('adds a list once, all or nothing, and at most 1000', async () => {
    const id = await newGroup()
    const [requestId, people] = [randomUUID(), [{ name: 'Asha Example', email: address() }]]
    expect(ok(await add(id, people, requestId))).toEqual({ added: 1 })
    expect(ok(await add(id, people, requestId))).toEqual({ added: 1 })
    expect(await peopleOfGroup(id)).toHaveLength(1)
    const many = (amount: number) =>
      Array.from({ length: amount }, (_, at) => ({ name: `Person ${at}`, email: '' }))
    expect(await add(id, many(1001))).toMatchObject({ ok: false, problem: 'invalid' })
    expect(await add(id, many(1000))).toMatchObject({ ok: false, problem: 'refused' })
    expect(await peopleOfGroup(id)).toHaveLength(1)
  })

  test('refuses a name that cannot be printed', async () => {
    const id = await newGroup()
    const answer = await add(id, [
      { name: 'Fine Example', email: '' },
      { name: '王 Example', email: '' },
    ])
    expect(answer).toMatchObject({ ok: false })
    expect(!answer.ok && answer.message).toContain('王')
    expect(await peopleOfGroup(id)).toHaveLength(0)
  })

  test('does not lose the change of somebody else', async () => {
    const id = await newGroup()
    const { version } = await now(id)
    ok(await made.saveGroup({ ...details, id, version, length: '4 hours' }))
    expect(await made.saveGroup({ ...details, id, version, length: '5 hours' })).toMatchObject({
      problem: 'changed',
    })
    expect((await now(id)).length).toBe('4 hours')
  })

  test('opens the last step only for a test of this version', async () => {
    const id = await newGroup()
    const { version } = await now(id)
    expect(await made.acceptTest({ group: id, version })).toMatchObject({ problem: 'refused' })
    ok(await add(id, [{ name: 'Asha Example', email: address() }]))
    used.emails += 1
    const sent = ok(
      await made.sendTest({
        group: id,
        version: (await now(id)).version,
        subject: 'Hello',
        message: 'For {person_name}, {certificate_id}.',
        to: address(),
      }),
    )
    ok(await made.acceptTest({ group: id, version: sent.version }))
    expect((await now(id)).isAccepted).toBe(true)
    ok(await add(id, [{ name: 'Bina Example', email: address() }]))
    // One more name is no other paper. Another sentence is.
    expect((await now(id)).isAccepted).toBe(true)
    ok(await made.changeDesign({ id, design: 'volunteer' }))
    const changed = await now(id)
    expect([changed.isTested, changed.isAccepted]).toEqual([false, false])
  })
})

describe('signatures', () => {
  test('are saved locked, and nothing gives the picture back', async () => {
    const id = await addSigner()
    const path = sql(`select file_path from private.signatures where id = ${id}`)
    const { data } = await adminDb.storage.from('signatures').download(path)
    const kept = Buffer.from(await data!.arrayBuffer())
    expect(kept.includes('PNG')).toBe(false)
    expect((await openSignature(path)).subarray(1, 4).toString()).toBe('PNG')
    expect(Object.keys((await signers())[0]!)).toEqual(['id', 'name', 'title'])
    expect(
      (await fetch(`${process.env.SUPABASE_URL}/storage/v1/object/public/signatures/${path}`)).ok,
    ).toBe(false)
  })

  test('go away for good, also the old picture after a new one', async () => {
    const id = await addSigner()
    const pathOf = () => sql(`select file_path from private.signatures where id = ${id}`)
    const first = pathOf()
    const again = { id, file: await samplePicture('#333'), agreed: true as const }
    expect(await signature.newPicture({ ...again, password: 'wrong password' })).toMatchObject({
      fields: { password: 'This is not your password.' },
    })
    expect(pathOf()).toBe(first)
    ok(await signature.newPicture({ ...again, password: admin.password }))
    const second = pathOf()
    ok(await signature.removeSigner({ id }))
    for (const path of [first, second]) {
      expect((await adminDb.storage.from('signatures').download(path)).data).toBeNull()
    }
    expect((await signers()).some((one) => one.id === id)).toBe(false)
  })

  test('are removed also when somebody approves at the same moment', async () => {
    const id = await addSigner()
    const rpc = adminDb.rpc.bind(adminDb)
    let blocked = 0
    const spy = vi.spyOn(adminDb, 'rpc').mockImplementation(((name: string, values: never) => {
      if (name !== 'signature_remove' || blocked) return rpc(name as never, values)
      blocked += 1
      return Promise.resolve({ data: null, error: { code: '40P01', message: 'deadlock detected' } })
    }) as never)
    ok(await signature.removeSigner({ id }))
    spy.mockRestore()
    expect(blocked).toBe(1)
    expect((await signers()).some((one) => one.id === id)).toBe(false)
  })

  test('need the password for every group, and the exact content of the page', async () => {
    const { id } = await readyGroup()
    expect(await approveNow(id, { password: 'wrong password' })).toMatchObject({
      fields: { password: 'This is not your password.' },
    })
    const hash = await hashOf(id)
    ok(await add(id, [{ name: 'Late Example', email: address() }]))
    expect(await approveNow(id, { hash })).toMatchObject({ problem: 'refused' })
    ok(await made.changeDesign({ id, design: 'volunteer' }))
    expect(await approveNow(id)).toMatchObject({ message: 'Send a test of this version first.' })
    expect(approvalOf(id)).toBe('')
  })
})

test('nobody but an admin past the second step does anything here', async () => {
  const { id } = await readyGroup(['Asha Example'])
  const hash = await hashOf(id)
  const file = await samplePicture()
  const password = admin.password
  const one = { id: 1, version: 1 }
  const people = [
    { who: null, problem: 'login' },
    { who: await makePerson('writer'), problem: 'not_allowed' },
    { who: await makePerson('maintainer'), problem: 'not_allowed' },
    { who: await makePerson('admin'), problem: 'second_step' },
  ]
  for (const { who, problem } of people) {
    browser.cookies.clear()
    if (who) await (problem === 'second_step' ? logIn : logInWithApp)(who)
    for (const answer of [
      await send.approve({ group: id, hash, send: true, password }),
      await send.openFiles({ group: id, password }),
      await send.sendAll({ group: id }),
      await send.stopAll({ group: id }),
      await send.sendAgain({ ...one, email: address() }),
      await send.markSent(one),
      await send.cancelCertificate({ id: 1 }),
      await made.saveGroup(details),
      await made.addCheckedIn({ group: id, all: true }),
      await add(id, [{ name: 'Asha', email: '' }]),
      await made.findAll({ words: 'asha' }),
      await signature.addSigner({ name: 'A', title: mine, file, agreed: true, password }),
      await signature.newPicture({ id: 1, file, agreed: true, password }),
      await signature.removeSigner({ id: 1 }),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
    expect((await files(id)).status).toBe(403)
  }
}, 60_000)

test('a helper with the right prepares a group, and gets no signature and no finished file', async () => {
  const { id } = await readyGroup(['Asha Example'])
  const hash = await hashOf(id)
  const helper = await makePerson('maintainer')
  sql(
    `update public.staff_accounts set rights = array_append(rights, 'certificates') where user_id = '${helper.id}'`,
  )
  browser.cookies.clear()
  await logInWithApp(helper)
  ok(await add(await newGroup(), [{ name: 'Bina Example', email: '' }]))
  const { password } = helper
  const file = await samplePicture()
  expect(await hashOf(id)).toBe(hash)
  for (const answer of [
    await send.approve({ group: id, hash, send: true, password }),
    await send.openFiles({ group: id, password }),
    await signature.addSigner({ name: 'A', title: mine, file, agreed: true, password }),
    await signature.newPicture({ id: 1, file, agreed: true, password }),
    await signature.removeSigner({ id: 1 }),
  ]) {
    expect(answer).toMatchObject({ ok: false, problem: 'not_allowed' })
  }
  expect((await files(id)).status).toBe(403)
  // Their own session at the database, without our website.
  const db = await sessionDb()
  expect((await db.rpc('signatures_list')).error).toBeTruthy()
  expect((await db.rpc('signature_uses')).error).toBeTruthy()
  for (const bucket of ['signatures', 'certificates']) {
    expect((await db.storage.from(bucket).list()).data ?? []).toEqual([])
  }
}, 60_000)

const files = (group: number, query = '') =>
  filesRoute(new Request(`http://localhost/api/certificates/${group}${query}`), {
    params: Promise.resolve({ group: String(group) }),
  })
const mineFile = (body: object) =>
  fileRoute(
    new Request('http://localhost/api/certificates/file', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  )

test('from the approval to the PDF in the hands of one person', async () => {
  const { id } = await readyGroup()
  ok(await approveNow(id, { send: false }))
  expect(await approveNow(id)).toMatchObject({ problem: 'refused' })
  const approval = approvalOf(id)
  const jobs = `where kind = 'certificates.make' and payload ->> 'approval' = '${approval}'`
  expect(sql(`select count(*) from private.jobs ${jobs}`)).toBe('1')
  sql(`delete from private.jobs ${jobs}`)
  expect(await make(approval)).toEqual({ result: 'done' })
  const people = await peopleOfGroup(id)
  expect(people.map(({ status }) => status)).toEqual(['not_sent', 'not_sent'])
  expect((await now(id)).state).toBe('made')
  const [asha] = people

  // The files: only after the password, only of this group.
  expect((await files(id)).status).toBe(403)
  expect(await send.openFiles({ group: id, password: 'wrong password' })).toMatchObject({
    ok: false,
  })
  expect((await files(id)).status).toBe(403)
  ok(await send.openFiles({ group: id, password: admin.password }))
  const other = await newGroup()
  expect((await files(other)).status).toBe(403)
  expect((await files(other, `?one=${asha!.id}`)).status).toBe(403)
  const all = await files(id)
  expect(all.headers.get('cache-control')).toContain('no-store')
  const packed = Buffer.from(await all.arrayBuffer())
  expect(packed.subarray(0, 2).toString()).toBe('PK')
  for (const name of ['people.csv', `Asha Example - ${asha!.number}.pdf`, 'सीता उदाहरण - ']) {
    expect(packed.includes(name)).toBe(true)
  }
  const draft = await (await files(id, `?one=${asha!.id}&as=draft`)).text()
  expect(draft).toMatch(/^X-Unsent: 1\r\n/)
  expect(draft).toContain(`To: ${asha!.email}`)
  expect(draft).toContain('Content-Type: application/pdf')
  expect((await files(id, '?one=999999999')).status).toBe(404)

  // The person: the code opens it, the ID alone does not.
  const link = linkValues(new URL(certificateLink({ id: asha!.number, version: 1 })).hash)
  const pdf = await mineFile(link)
  expect(pdf.headers.get('content-type')).toBe('application/pdf')
  expect(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 5)
      .toString(),
  ).toBe('%PDF-')
  expect((await mineFile({ ...link, code: 'x' })).status).toBe(404)
  expect((await mineFile({ ...link, id: people[1]!.number })).status).toBe(404)
  expect((await mineFile({ ...link, version: 2 })).status).toBe(404)
  expect(ok(await certificateOfLink(link))).toMatchObject({ name: 'Asha Example' })
  for (const wrong of [{ code: 'x' }, { id: people[1]!.number }, { version: 2 }]) {
    expect(await certificateOfLink({ ...link, ...wrong })).toMatchObject({ problem: 'refused' })
  }

  // Everybody else: four facts.
  const typed = asha!.number.toLowerCase().replaceAll('-', ' ')
  expect(ok(await checkCertificate({ number: typed })).found).toEqual({
    number: asha!.number,
    name: 'Asha Example',
    event: paper.title,
    date: paper.date,
    slug: null,
  })

  // Another address ends the old link. Cancelled ends everything.
  ok(await send.sendAgain({ id: asha!.id, version: 1, email: address() }))
  expect((await mineFile(link)).status).toBe(404)
  expect(await send.sendAgain({ id: asha!.id, version: 1, email: address() })).toMatchObject({
    problem: 'changed',
  })
  ok(await send.cancelCertificate({ id: asha!.id }))
  const unknown = await checkCertificate({ number: 'WS27-ZZZZ-ZZ' })
  expect(await checkCertificate({ number: asha!.number })).toEqual(unknown)
  expect(ok(unknown)).toEqual({ found: null })
}, 60_000)

test('a name that changes while the PDF is made never becomes a certificate', async () => {
  const { id } = await readyGroup(['Old Example'])
  ok(await approveNow(id))
  const approval = approvalOf(id)
  const [person] = await peopleOfGroup(id)
  const rpc = adminDb.rpc.bind(adminDb)
  const paths: string[] = []
  const spy = vi.spyOn(adminDb, 'rpc').mockImplementation(((name: string, values: never) => {
    if (name === 'certificate_made') {
      paths.push((values as { p_file_path: string }).p_file_path)
      sql(`update public.certificates set person_name = 'New Example' where id = ${person!.id}`)
    }
    return rpc(name as never, values)
  }) as never)
  expect(await make(approval)).toEqual({ result: 'done' })
  spy.mockRestore()
  expect(await peopleOfGroup(id)).toMatchObject([{ name: 'New Example', status: 'draft' }])
  expect(paths).toHaveLength(1)
  expect((await adminDb.storage.from('certificates').download(paths[0]!)).data).toBeNull()
  ok(await approveNow(id))
  expect(await make(approvalOf(id))).toEqual({ result: 'done' })
  const [now] = await peopleOfGroup(id)
  expect(ok(await checkCertificate({ number: now!.number })).found?.name).toBe('New Example')
}, 60_000)

test('a name from a sign-up that we cannot print holds up the approval', async () => {
  const { id } = await readyGroup(['Asha Example'])
  sql(
    `insert into public.certificates (batch_id, person_name, email) values (${id}, '王 Example', '${address()}')`,
  )
  expect((await peopleOfGroup(id)).map(({ missing }) => missing)).toEqual([[], ['王']])
  expect(await approveNow(id)).toMatchObject({
    message: 'A name has letters we cannot print. Correct it first.',
  })
}, 60_000)

test('a helper sends a finished certificate again, and only to the same address', async () => {
  const { id } = await readyGroup(['Asha Example'])
  ok(await approveNow(id, { send: false }))
  await make(approvalOf(id))
  const [asha] = await peopleOfGroup(id)
  const helper = await makePerson('maintainer')
  sql(
    `update public.staff_accounts set rights = array_append(rights, 'certificates') where user_id = '${helper.id}'`,
  )
  browser.cookies.clear()
  await logInWithApp(helper)
  const again = { id: asha!.id, version: 1 }
  expect(await send.sendAgain({ ...again, email: address() })).toMatchObject({
    message: 'The PDF holds signatures, so only an admin can send it to another address.',
  })
  ok(await send.sendAgain({ ...again, email: asha!.email! }))
  expect((await peopleOfGroup(id))[0]).toMatchObject({ email: asha!.email, version: 2 })
}, 60_000)

test('switched off, a waiting email waits', async () => {
  const { id } = await readyGroup(['Asha Example'])
  ok(await approveNow(id))
  await make(approvalOf(id))
  const [asha] = await peopleOfGroup(id)
  const rpc = adminDb.rpc.bind(adminDb)
  const spy = vi.spyOn(adminDb, 'rpc').mockImplementation((async (name: string, values: never) => {
    const answer = await rpc(name as never, values)
    return name === 'certificate_letter'
      ? { ...answer, data: [{ ...(answer.data as unknown as object[])[0], is_off: true }] }
      : answer
  }) as never)
  const sent = await handlers['email.certificate']!({ certificate: asha!.id, version: 1 }, false)
  spy.mockRestore()
  expect(sent).toMatchObject({ result: 'later' })
}, 60_000)

test('an admin sends the rest of a full day with Gmail, a helper does not', async () => {
  const { password, ...other } = await makePerson('admin')
  browser.cookies.clear()
  await logInWithApp({ password, ...other })
  const { id } = await readyGroup(['Asha Example', 'Bina Example'])
  ok(await approveNow(id, { password }))
  await make(approvalOf(id))
  const ours = `kind = 'email.certificate' and payload ->> 'certificate' in (select id::text from public.certificates where batch_id = ${id})`
  sql(
    `update private.jobs set waits_for_quota = true, run_at = now() + interval '1 day' where ${ours}`,
  )
  expect(await mailboxRest(id)).toMatchObject({ waiting: 2 })
  const helper = await makePerson('maintainer')
  sql(
    `update public.staff_accounts set rights = array_append(rights, 'certificates') where user_id = '${helper.id}'`,
  )
  const mine = new Map(browser.cookies)
  browser.cookies.clear()
  await logInWithApp(helper)
  expect(await send.sendRestFromMailbox({ id })).toMatchObject({ ok: false })
  browser.cookies.clear()
  for (const [name, value] of mine) browser.cookies.set(name, value)
  expect(ok(await send.sendRestFromMailbox({ id }))).toEqual({ emails: 2 })
  expect(sql(`select count(*) from private.jobs where way = 'gmail' and ${ours}`)).toBe('2')

  // Our own limit of the day is not the limit of Gmail.
  const rpc = adminDb.rpc.bind(adminDb)
  const spy = vi.spyOn(adminDb, 'rpc').mockImplementation((async (name: string, values: never) => {
    const answer = await rpc(name as never, values)
    return name === 'certificate_letter'
      ? { ...answer, data: [{ ...(answer.data as unknown as object[])[0], is_full: true }] }
      : answer
  }) as never)
  const [asha] = await peopleOfGroup(id)
  const sendOne = async () =>
    handlers['email.certificate']!({ certificate: asha!.id, version: 1 }, false)
  expect(await sendOne()).toMatchObject({ result: 'quota' })
  expect(await sendingWay.run('gmail', sendOne)).toEqual({ result: 'done' })
  spy.mockRestore()
  expect(
    sql(`select way, state from private.email_messages where address = '${asha!.email}'`),
  ).toBe('gmail|sent')
}, 60_000)

test('a search finds a person without an address in the page', async () => {
  const { id } = await readyGroup(['Findable Example'])
  const { words, groups, found } = ok(await made.findAll({ words: `findable` }))
  expect(words).toBe('findable')
  expect(groups).toEqual([])
  expect(found.some(({ group }) => group.id === id)).toBe(true)
  expect(ok(await made.findAll({ words: `python ${mine}` })).groups.length).toBeGreaterThan(0)
}, 60_000)

test('an approval ends after 10 minutes, and does nothing for another group', async () => {
  // The first one typed the password as often as the limit lets them.
  const { password, ...other } = await makePerson('admin')
  browser.cookies.clear()
  await logInWithApp({ password, ...other })
  const { id } = await readyGroup(['Asha Example'])
  const second = await readyGroup(['Bina Example'])
  ok(await approveNow(id, { password }))
  const approval = approvalOf(id)
  sql(
    `update private.signature_approvals set expires_at = now() - interval '1 second' where id = '${approval}'`,
  )
  expect(await make(approval)).toEqual({ result: 'done' })
  expect((await peopleOfGroup(id))[0]!.status).toBe('draft')
  expect((await peopleOfGroup(second.id))[0]!.status).toBe('draft')
  ok(await approveNow(id, { password }))
  expect(await make(approvalOf(id))).toEqual({ result: 'done' })
  expect((await peopleOfGroup(id))[0]!.status).toBe('waiting')
}, 60_000)

test('the public check stops after 30 tries a minute from one address', async () => {
  const number = 'WS27-ZZZZ-ZZ'
  const answers = await Promise.all(Array.from({ length: 31 }, () => checkCertificate({ number })))
  expect(answers.filter(({ ok }) => ok)).toHaveLength(30)
  expect(answers.find(({ ok }) => !ok)).toMatchObject({ problem: 'too_many' })
})

test('no log ever holds a name, an address or a path of a signature', () => {
  const all = said.join('\n')
  expect(all).not.toMatch(/Example|example\.test|\.bin/)
})
