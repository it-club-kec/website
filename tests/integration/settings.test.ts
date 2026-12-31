import { randomUUID } from 'node:crypto'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { logOut } from '@/features/account/actions'
import { changeName, changePassword } from '@/features/account/settings-actions'
import { anyStaff, currentAccount, requireStaff } from '@/lib/auth/staff'
import { sessionDb } from '@/lib/db/session'
import {
  appCode,
  become,
  elsewhere,
  logIn,
  logInWithApp,
  makePerson,
  passSecondStep,
  removePeople,
  sql,
  type Person,
} from '../support/people'
import { browser } from '../support/request'

beforeEach(() => browser.cookies.clear())
afterAll(removePeople)

const sessionsOf = ({ id }: Person) =>
  sql(`select count(*) from auth.sessions where user_id = '${id}'`)
const change = (current: string, password: string, code?: string) =>
  changePassword({ current, password, again: password, ...(code && { code }) })

test('a new password needs the old one, keeps this device and ends every other', async () => {
  const person = await makePerson('writer')
  const password = randomUUID()
  await logIn(person)
  const other = await elsewhere(() => logIn(person))

  expect(await change('not the password', password)).toMatchObject({
    fields: { current: expect.any(String) },
  })
  expect(
    await changePassword({ current: person.password, password, again: 'something else' }),
  ).toMatchObject({ fields: { again: expect.any(String) } })
  expect(await change(person.password, person.password)).toMatchObject({
    fields: { password: expect.any(String) },
  })
  expect(sessionsOf(person)).toBe('2')

  expect(await change(person.password, password)).toMatchObject({ ok: true })
  expect(await requireStaff(anyStaff)).toMatchObject({ userId: person.id })
  expect(sessionsOf(person)).toBe('1')
  become(other.there)
  expect(await currentAccount()).toBeNull()
  await expect(logIn(person)).rejects.toMatchObject({ code: 'invalid_credentials' })
  await logIn({ ...person, password })
})

test('it also works a week after the login, without a code by email', async () => {
  const person = await makePerson('writer')
  await logIn(person)
  sql(
    `update auth.sessions set created_at = now() - interval '7 days' where user_id = '${person.id}'`,
  )
  expect(await change(person.password, randomUUID())).toMatchObject({ ok: true })
})

test('with an authenticator app it needs the code too, and stays past the second step', async () => {
  const person = await makePerson('admin')
  const secret = await logInWithApp(person)
  const password = randomUUID()
  expect(await change(person.password, password)).toMatchObject({
    fields: { code: 'Write the code from your authenticator app.' },
  })
  expect(await change(person.password, password, '000000')).toMatchObject({
    fields: { code: expect.stringContaining('wrong') },
  })
  expect(sessionsOf(person)).toBe('1')
  expect(await change(person.password, password, appCode(secret))).toMatchObject({ ok: true })
  expect(await requireStaff(anyStaff)).toMatchObject({ secondStep: true })
  expect(sessionsOf(person)).toBe('1')
})

test('Activity has a line for every change of the own account', async () => {
  const person = await makePerson('writer')
  await logIn(person)
  await passSecondStep()
  const { auth } = await sessionDb()
  const app = (await auth.mfa.listFactors()).data!.totp[0]!
  await auth.mfa.unenroll({ factorId: app.id })
  expect(await change(person.password, randomUUID())).toMatchObject({ ok: true })
  expect(await logOut({ everywhere: true })).toMatchObject({ ok: true })
  expect(
    sql(
      `select string_agg(action, ' ' order by id) from private.activity where actor = '${person.id}'`,
    ),
  ).toBe('app_added app_removed password_changed logged_out_everywhere')
})

test('nobody can guess the old password here', { retry: 2 }, async () => {
  const person = await makePerson('writer')
  await logIn(person)
  for (let i = 0; i < 5; i++) await change('not the password', randomUUID())
  expect(await change(person.password, randomUUID())).toMatchObject({ problem: 'too_many' })
})

test('everybody changes only their own name', async () => {
  const [person, other] = [await makePerson('writer'), await makePerson('writer')]
  const nameOf = ({ id }: Person) =>
    sql(`select display_name from public.staff_accounts where user_id = '${id}'`)
  await logIn(person)
  expect(await changeName({ name: '  New   Name ' })).toMatchObject({ ok: true })
  expect(nameOf(person)).toBe('New Name')
  expect(nameOf(other)).toBe('Test Person')
  expect(await changeName({ name: ' ' })).toMatchObject({ problem: 'invalid' })
})

test('without an active role nothing here works', async () => {
  const calls = () => [changeName({ name: 'New Name' }), change('old password', randomUUID())]
  for (const answer of await Promise.all(calls()))
    expect(answer).toMatchObject({ problem: 'login' })
  for (const person of [await makePerson(null), await makePerson('admin', 'disabled')]) {
    await logIn(person)
    for (const answer of await Promise.all(calls())) {
      expect(answer).toMatchObject({ problem: 'not_allowed' })
    }
  }
  await logIn(await makePerson('admin'))
  for (const answer of await Promise.all(calls())) {
    expect(answer).toMatchObject({ problem: 'second_step' })
  }
})
