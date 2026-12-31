import { afterAll, beforeAll, beforeEach, expect, test } from 'vitest'
import { GET } from '@/app/api/joining/cv/[id]/route'
import { askToJoin } from '@/features/joining/actions'
import { findRequests, newRequests } from '@/features/joining/staff'
import { adminDb } from '@/lib/db/admin'
import { handlers } from '@/lib/jobs/handlers'
import { badCv, isBad } from '../support/cv'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { address, removeMine } from '../support/registrations'
import { browser, newAddress } from '../support/request'
import { borrowSettings } from '../support/settings'

let putBack = () => {}
beforeEach(() => {
  browser.cookies.clear()
  browser.address = newAddress()
})
beforeAll(async () => {
  putBack = await borrowSettings()
  sql('update public.site_settings set joining_open = true')
})
afterAll(() => {
  putBack()
  removeMine()
  removePeople()
})

const form = {
  name: 'Test Person',
  phone: '+977 981-234-5678',
  semester: '3' as const,
  message: '',
  interests: [],
  news: false,
}
const pdfFile = async (name = 'cv.pdf') =>
  new File([new Uint8Array(await badCv())], name, { type: 'application/pdf' })
const rowOf = (email: string) => {
  const [id = '', cv = ''] = sql(
    `select id, cv from public.join_requests where email = '${email}'`,
  ).split('|')
  return { id, cv }
}
const deletionOf = (file: string) =>
  sql(`select run_at > now() + interval '30 minutes' from private.jobs
    where idempotency_key = 'files.delete/cvs/${file}' and state = 'waiting'`)
const download = (id: string) =>
  GET(new Request('http://localhost/'), { params: Promise.resolve({ id }) })
const isStored = async (file: string) =>
  Boolean((await adminDb.storage.from('cvs').download(`${file}.pdf`)).data)

test('a CV is cleaned, kept closed, given to the inbox only and deleted with the request', async () => {
  const email = address()
  const answer = await askToJoin({ ...form, email, cv: await pdfFile() })
  expect(answer).toEqual({ ok: true, data: { result: 'saved' } })
  const { id, cv } = rowOf(email)
  expect(cv).toMatch(/^[0-9a-f-]{36}$/)
  expect(deletionOf(cv)).toBe('')

  const open = adminDb.storage.from('cvs').getPublicUrl(`${cv}.pdf`).data.publicUrl
  expect((await fetch(open)).ok).toBe(false)
  expect((await download(id)).status).toBe(403)
  await logIn(await makePerson('writer'))
  expect((await download(id)).status).toBe(403)

  browser.cookies.clear()
  await logInWithApp(await makePerson('admin'))
  const file = await download(id)
  expect(file.status).toBe(200)
  expect(file.headers.get('content-disposition')).toBe(`attachment; filename="cv-${id}.pdf"`)
  expect(file.headers.get('x-content-type-options')).toBe('nosniff')
  const pdf = Buffer.from(await file.arrayBuffer())
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-')
  expect(isBad(await badCv())).toBe(true)
  expect(isBad(pdf)).toBe(false)
  const found = await findRequests(email)
  expect(found.requests).toMatchObject([{ id: Number(id), hasCv: true, phone: '9812345678' }])

  sql(`delete from public.join_requests where id = ${id}`)
  expect(deletionOf(cv)).toBe('f')
  const work = handlers['files.delete']!
  await work({ bucket: 'cvs', path: `${cv}.pdf` }, {} as never)
  expect(await isStored(cv)).toBe(false)
  sql(`delete from private.jobs where idempotency_key = 'files.delete/cvs/${cv}'`)
})

test('a second request with the same email does not change the first CV', async () => {
  const email = address()
  await askToJoin({ ...form, email, cv: await pdfFile() })
  const first = rowOf(email)
  const before = sql(`select coalesce(max(id), 0) from private.jobs`)
  expect(await askToJoin({ ...form, email, cv: await pdfFile('other.pdf') })).toMatchObject({
    ok: true,
  })
  expect(rowOf(email)).toEqual(first)
  const left = sql(`select payload ->> 'path' from private.jobs where id > ${before}
    and idempotency_key like 'files.delete/cvs/%' and run_at > now()`)
  expect(left).toMatch(/^[0-9a-f-]{36}\.pdf$/)
  await adminDb.storage.from('cvs').remove([left, `${first.cv}.pdf`])
  sql(`delete from private.jobs where payload ->> 'path' = '${left}'`)
})

test('no CV is fine, and a file that is not a PDF saves nothing', async () => {
  const email = address()
  const fake = new File(['MZ this is a program'], 'cv.pdf', { type: 'application/pdf' })
  expect(await askToJoin({ ...form, email, cv: fake })).toMatchObject({
    ok: false,
    problem: 'invalid',
    fields: { cv: expect.stringMatching(/^This is not a PDF/) },
  })
  const large = new File([new Uint8Array(2_000_001)], 'cv.pdf')
  expect(await askToJoin({ ...form, email, cv: large })).toMatchObject({
    fields: { cv: 'This CV is too large. Use one under 2 MB.' },
  })
  expect(rowOf(email).id).toBe('')
  expect(await askToJoin({ ...form, email })).toMatchObject({ ok: true })
  expect(rowOf(email).cv).toBe('')
  await logInWithApp(await makePerson('admin'))
  expect((await download(rowOf(email).id)).status).toBe(404)
  expect((await newRequests()).every(({ hasCv }) => typeof hasCv === 'boolean')).toBe(true)
})

test('while joining is closed no file is saved', async () => {
  sql('update public.site_settings set joining_open = false')
  const before = sql(`select coalesce(max(id), 0) from private.jobs`)
  const answer = await askToJoin({ ...form, email: address(), cv: await pdfFile() })
  expect(answer).toEqual({ ok: true, data: { result: 'closed' } })
  expect(
    sql(`select count(*) from private.jobs where id > ${before}
      and idempotency_key like 'files.delete/cvs/%'`),
  ).toBe('0')
})
