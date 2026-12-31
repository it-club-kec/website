import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import * as made from '@/features/certificates/actions'
import { groupById, hashOf, peopleOfGroup, signers } from '@/features/certificates/queries'
import { approve } from '@/features/certificates/send-actions'
import { addSigner } from '@/features/certificates/signature-actions'
import type { ActionResult } from '@/lib/action-result'
import { adminDb } from '@/lib/db/admin'
import { dailyEmails } from '@/lib/email/send'
import { runJobs } from '@/lib/jobs/run'
import { removeGroups, removeSignatures, samplePicture } from '../support/certificates'
import { logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { address, giveBackQuota, mine, removeMine } from '../support/registrations'
import { openSql } from '../support/sql'

/** What the email service got. The same key twice is one email there, as long as the words are the same. */
const service = vi.hoisted(() => ({ arrived: new Map<string, string>(), asked: 0, wrong: 0 }))
vi.mock('@/lib/email/provider', async (load) => ({
  ...(await load<typeof import('@/lib/email/provider')>()),
  deliver: async (mail: {
    key: string
    to: string
    html: string
    attachments?: { content: Buffer }[]
  }) => {
    service.asked += 1
    const content = `${mail.to} ${mail.html.length} ${mail.attachments?.[0]?.content.toString('base64')}`
    const before = service.arrived.get(mail.key)
    if (before && before !== content) service.wrong += 1
    service.arrived.set(mail.key, content)
    return { state: 'sent', id: `many-${mail.key}` }
  },
}))

const storage = vi.hoisted(() => ({ waitMs: 0 }))
vi.mock('@/lib/storage/certificates', async (load) => {
  const real = await load<typeof import('@/lib/storage/certificates')>()
  return {
    ...real,
    saveCertificate: async (path: string, pdf: Buffer) => {
      await new Promise((done) => setTimeout(done, storage.waitMs))
      return real.saveCertificate(path, pdf)
    },
  }
})

const people = 300
const database = openSql()
const normal = { ...dailyEmails }
beforeAll(async () => {
  for (const method of ['log', 'info', 'warn', 'error'] as const) {
    vi.spyOn(console, method).mockImplementation(() => {})
  }
  await logInWithApp(await makePersonOnce())
  // Another run of the tests may hold the queue for a while.
}, 300_000)
afterAll(async () => {
  vi.restoreAllMocks()
  Object.assign(dailyEmails, normal)
  giveBackQuota(service.asked, service.asked)
  removeGroups()
  const files = removeSignatures()
  if (files.length) await adminDb.storage.from('signatures').remove(files)
  removeMine()
  removePeople()
  database.close()
}, 60_000)

let admin: Awaited<ReturnType<typeof makePerson>>
const makePersonOnce = async () => (admin = await makePerson('admin'))
const ok = <Data>(answer: ActionResult<Data>) => {
  if (!answer.ok) throw new Error(answer.message)
  return answer.data
}

/**
 * The queue of the shared database holds jobs of others too, so these workers take only ours. They
 * also die: now and then right after the work, before they can write down that it is done.
 */
function ownWorkers(ours: string, mayDie: () => boolean) {
  const real = adminDb.rpc.bind(adminDb)
  const answer = (data: unknown) => ({
    data,
    error: null,
    count: null,
    status: 200,
    statusText: 'OK',
  })
  vi.spyOn(adminDb, 'rpc').mockImplementation((async (name: string, ...rest: unknown[]) => {
    if (name === 'jobs_recover') return answer([])
    if (name === 'jobs_claim') {
      const row =
        await database.ask(`update private.jobs j set state = 'running', attempts = j.attempts + 1,
          waits_for_quota = false, lock_token = gen_random_uuid(), locked_until = now() + interval '2 minutes'
        where j.id = (select id from private.jobs where state = 'waiting' and run_at <= now() and ${ours}
          order by priority, id limit 1 for update skip locked)
        returning json_build_object('id', id, 'kind', kind, 'payload', payload, 'attempts', attempts, 'lock_token', lock_token)`)
      return answer(row ? [JSON.parse(row)] : [])
    }
    const dies = ['jobs_finish', 'email_settle', 'certificate_made', 'certificate_sent']
    if (dies.includes(name) && mayDie()) throw new Error('The worker is gone.')
    return (real as (...values: unknown[]) => unknown)(name, ...rest)
  }) as never)
}

/** A group with names, approved. */
async function approvedGroup(amount: number, send: boolean) {
  const title = `Sample ${mine} ${randomUUID().slice(0, 6)}`
  ok(
    await addSigner({
      name: 'Sample Signer',
      title,
      file: await samplePicture(),
      agreed: true,
      password: admin.password,
    }),
  )
  const signer = (await signers()).find((one) => one.title === title)!.id
  const { id } = ok(
    await made.saveGroup({
      design: 'workshop',
      title: `Python ${mine}`,
      date: '2027-02-14',
      length: '3 hours',
      sentence: 'for finishing a workshop.',
      kind: 'other',
      event: '',
      label: '',
      projectUrl: '',
      signatures: [String(signer)],
    }),
  )
  const names = Array.from({ length: amount }, (_, at) => ({
    name: `Person ${at + 1} Example`,
    email: address(`person${at + 1}`),
  }))
  ok(await made.addNames({ group: id, requestId: randomUUID(), people: names }))
  sql(
    `update public.certificate_batches set tested_version = version, accepted_version = version where id = ${id}`,
  )
  ok(await approve({ group: id, hash: await hashOf(id), send, password: admin.password }))
  return id
}

test(`${people} certificates arrive once each over several days, whatever happens to the workers`, async () => {
  const id = await approvedGroup(people, true)
  const approvals = `(select a.id::text from private.signature_approvals a where a.batch_id = ${id})`
  const certificates = `(select c.id::text from public.certificates c where c.batch_id = ${id})`
  const ours = `(kind = 'certificates.make' and payload ->> 'approval' in ${approvals}
    or kind = 'email.certificate' and payload ->> 'certificate' in ${certificates})`
  let calls = 0
  let dead = 0
  ownWorkers(ours, () => {
    calls += 1
    if (calls % 41) return false
    dead += 1
    return true
  })
  /** Two at once. One that died leaves its job and its certificate locked until the time is over. */
  async function work() {
    for (;;) {
      const done = await Promise.allSettled([runJobs({ seconds: 25 }), runJobs({ seconds: 25 })])
      sql(`update private.jobs set state = 'waiting', lock_token = null, locked_until = null, run_at = now(), attempts = 0
        where state = 'running' and ${ours};
        update private.jobs set run_at = now() where state = 'waiting' and not waits_for_quota and ${ours};
        update private.approval_items set taken_at = taken_at - interval '1 minute' where approval_id in
          (select id from private.signature_approvals where batch_id = ${id})`)
      if (done.every((one) => one.status === 'fulfilled' && one.value === 0)) return
    }
  }

  const usedBefore = Number(
    sql(
      `select coalesce(max(bulk), 0) from private.email_quota where day = (now() at time zone 'UTC')::date`,
    ),
  )
  const perDay: number[] = []
  const started = Date.now()
  for (let day = 1; day <= 7 && service.arrived.size < people; day += 1) {
    // The next day has room for 70 more.
    Object.assign(dailyEmails, { all: 100_000, bulk: usedBefore + 70 * day })
    sql(
      `update private.jobs set run_at = now(), waits_for_quota = false where state = 'waiting' and ${ours}`,
    )
    const before = service.arrived.size
    await work()
    perDay.push(service.arrived.size - before)
  }
  process.stdout.write(`${perDay.join('+')} in ${Date.now() - started} ms, ${dead} workers died\n`)

  // An email whose worker died counts twice for the day, so a day can end a few below 70, never above.
  expect(Math.max(...perDay)).toBeLessThanOrEqual(70)
  expect(perDay.length).toBeGreaterThanOrEqual(5)
  expect(dead).toBeGreaterThan(20)
  expect(service.wrong).toBe(0)
  const all = await peopleOfGroup(id)
  expect(new Set(all.map(({ status }) => status))).toEqual(new Set(['sent']))
  expect([...service.arrived.keys()].sort()).toEqual(
    all.map(({ number }) => `certificate/${number}/v1`).sort(),
  )
  const to = [...service.arrived.values()].map((content) => content.split(' ')[0])
  expect(new Set(to).size).toBe(people)
  expect((await groupById(id))!.state).toBe('done')
}, 600_000)

test('one worker needs no pause between the jobs of one approval, so 1000 fit into the 10 minutes', async () => {
  vi.mocked(adminDb.rpc).mockRestore?.()
  const amount = 240
  const id = await approvedGroup(amount, false)
  const approvals = `(select a.id::text from private.signature_approvals a where a.batch_id = ${id})`
  ownWorkers(`(kind = 'certificates.make' and payload ->> 'approval' in ${approvals})`, () => false)
  // Together with the drawing each one takes half a second or more.
  storage.waitMs = 500
  const started = Date.now()
  await runJobs({ seconds: 50 })
  const seconds = (Date.now() - started) / 1000
  storage.waitMs = 0
  const all = await peopleOfGroup(id)
  const made = all.filter(({ status }) => status !== 'draft').length
  process.stdout.write(`${made} made in ${seconds} s by one worker\n`)
  // Called once a minute, 10 times.
  expect(made).toBe(amount)
  expect((seconds / amount) * 1000).toBeLessThan(6 * 50)
}, 180_000)
