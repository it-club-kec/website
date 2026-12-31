import { randomUUID } from 'node:crypto'
import { afterAll, beforeEach, expect, test } from 'vitest'
import { chooseNewPassword, openEmailLink } from '@/features/account/actions'
import { emailStates } from '@/features/inbox/queries'
import { invitePerson, resetSecondStep, setAccount } from '@/features/staff/actions'
import { staffPeople } from '@/features/staff/people'
import { anyStaff, currentAccount, requireStaff } from '@/lib/auth/staff'
import {
  accountOf,
  become,
  elsewhere,
  emailToken,
  logIn,
  logInWithApp,
  makePerson,
  removePeople,
  spendTries,
  sql,
  tag,
  type Person,
} from '../support/people'
import { browser } from '../support/request'

beforeEach(() => browser.cookies.clear())
afterAll(removePeople)

const accountRow = ({ id }: { id: string }) =>
  sql(`select role, status from public.staff_accounts where user_id = '${id}'`)
const everybody = async () => (await staffPeople('accounts', 0, 1000)).people
const answers = (...people: { id: string }[]) =>
  sql(`select count(*) from private.jobs where kind = 'email.access_answer'
    and payload->>'user' in (${people.map(({ id }) => `'${id}'`).join()})`)
const newEmail = () => `test-${tag()}@example.test`
const makeWriter = (person: Person, password: string) =>
  setAccount({
    userId: person.id,
    role: 'writer',
    writerFrom: 'club',
    status: 'active',
    password,
  })

test('nobody but an admin past the second step can use any of it', async () => {
  const target = await makePerson('maintainer')
  const secret = await elsewhere(() => logInWithApp(target))
  const email = newEmail()
  const callers: [Person | null, string][] = [
    [null, 'login'],
    [await makePerson(null), 'not_allowed'],
    [await makePerson('admin', 'disabled'), 'not_allowed'],
    [await makePerson('writer'), 'not_allowed'],
    [await makePerson('maintainer'), 'not_allowed'],
    [await makePerson('admin'), 'second_step'],
  ]
  for (const [caller, problem] of callers) {
    browser.cookies.clear()
    if (caller) await (problem === 'second_step' ? logIn : logInWithApp)(caller)
    const password = caller?.password ?? 'a password'
    for (const answer of [
      await makeWriter(target, password),
      await resetSecondStep({ userId: target.id, password }),
      await invitePerson({ email, name: 'Test Person', role: 'admin', password }),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
    await expect(staffPeople('accounts')).rejects.toMatchObject({ code: '42501' })
  }
  expect(accountRow(target)).toBe('maintainer|active')
  expect(accountOf(email)).toBe('')
  become(secret.there)
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'maintainer' })
})

test('a new role needs the password of the admin and logs the person out at once', async () => {
  const boss = await makePerson('admin')
  const person = await makePerson('writer')
  await logInWithApp(boss)
  const change = (password: string) =>
    setAccount({ userId: person.id, role: 'maintainer', status: 'active', password })
  const theirs = await elsewhere(() => logIn(person))

  expect(await change(person.password)).toMatchObject({
    fields: { password: expect.any(String) },
  })
  expect(accountRow(person)).toBe('writer|active')
  expect(await change(boss.password)).toMatchObject({ ok: true })
  expect(accountRow(person)).toBe('maintainer|active')
  expect(await requireStaff(anyStaff)).toMatchObject({ userId: boss.id, secondStep: true })
  // Checking the password opened a session. It is closed again.
  expect(sql(`select count(*) from auth.sessions where user_id = '${boss.id}'`)).toBe('1')

  become(theirs.there)
  expect(await currentAccount()).toBeNull()
})

test('an admin cannot change their own role or switch themself off', async () => {
  const boss = await makePerson('super_admin')
  await logInWithApp(boss)
  const own = { userId: boss.id, password: boss.password }
  for (const change of [
    { role: 'maintainer', status: 'active' },
    { role: 'super_admin', status: 'disabled' },
  ] as const) {
    expect(await setAccount({ ...own, ...change })).toMatchObject({
      problem: 'refused',
      message: expect.stringContaining('Another super admin'),
    })
  }
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'super_admin' })
})

test('approve lets a waiting person in, decline and switching off keep them out', async () => {
  const boss = await makePerson('admin')
  const [liked, declined] = [await makePerson(null), await makePerson(null)]
  await logInWithApp(boss)
  const waiting = await elsewhere(() => logIn(liked))
  expect(await makeWriter(liked, boss.password)).toMatchObject({ ok: true })
  const off = { role: null, status: 'disabled' as const, password: boss.password }
  expect(await setAccount({ userId: declined.id, ...off })).toMatchObject({ ok: true })
  expect(accountRow(declined)).toBe('|disabled')
  // Active without a role would be an account that nobody understands.
  expect(
    await setAccount({ userId: declined.id, ...off, status: 'active' } as never),
  ).toMatchObject({ problem: 'invalid' })

  expect(answers(liked, declined)).toBe('2')
  const shown = await emailStates([`access_answer/${liked.id}`])
  expect([...shown.values()]).toHaveLength(1)
  // Switched off and on again, or a new role, is not an answer.
  expect(await setAccount({ userId: liked.id, ...off })).toMatchObject({ ok: true })
  expect(await makeWriter(liked, boss.password)).toMatchObject({ ok: true })
  expect(answers(liked, declined)).toBe('2')

  // Declined first and let in later is a new answer, once the first email is out.
  sql(
    `update private.jobs set state = 'done' where idempotency_key = 'access_answer/${declined.id}'`,
  )
  expect(await makeWriter(declined, boss.password)).toMatchObject({ ok: true })
  expect(answers(declined)).toBe('2')
  expect([...(await emailStates([`access_answer/${declined.id}/later`]))]).toHaveLength(1)

  become(waiting.there)
})

test('people who only asked are counted apart from the accounts, the first one first', async () => {
  const boss = await makePerson('admin')
  const waiting = [await makePerson(null), await makePerson(null)]
  const unconfirmed = newEmail()
  await emailToken('signup', unconfirmed)
  await logInWithApp(boss)
  const asking = await staffPeople('asking', 0, 1000)
  const ids = asking.people.map(({ userId }) => userId)
  expect(ids.filter((id) => waiting.some((person) => person.id === id))).toEqual(
    waiting.map(({ id }) => id),
  )
  expect(asking.total).toBe(ids.length)
  const first = await staffPeople('asking', 0, 1)
  expect(first).toEqual({ people: [asking.people[0]], total: expect.any(Number) })
  expect(first.total).toBeGreaterThanOrEqual(2)

  const accounts = await everybody()
  expect(accounts.some(({ status }) => status === 'pending')).toBe(false)
  expect(accounts).toContainEqual(expect.objectContaining({ userId: boss.id }))
  const late = (await staffPeople('unconfirmed', 0, 1000)).people
  expect(late).toContainEqual(expect.objectContaining({ email: unconfirmed, confirmed: false }))
})

test('after a lost phone a super admin resets the second step, never oneself', async () => {
  const [boss, unlucky] = [await makePerson('super_admin'), await makePerson('admin')]
  const phone = await elsewhere(() => logInWithApp(unlucky))
  await logInWithApp(boss)
  const reset = ({ id }: Person) => resetSecondStep({ userId: id, password: boss.password })
  expect(await reset(boss)).toMatchObject({ problem: 'refused', message: expect.any(String) })
  expect(await reset(unlucky)).toMatchObject({ ok: true })
  expect(await everybody()).toContainEqual(
    expect.objectContaining({ userId: unlucky.id, hasApp: false }),
  )

  become(phone.there)
  expect(await currentAccount()).toBeNull()
  await logIn(unlucky)
  expect(await currentAccount()).toMatchObject({ hasApp: false, secondStep: false })
})

test('without the own password nobody is invited and no second step is reset', async () => {
  const [boss, other] = [await makePerson('admin'), await makePerson('admin')]
  await elsewhere(() => logInWithApp(other))
  await logInWithApp(boss)
  const [email, password] = [newEmail(), 'not the password']
  for (const answer of [
    await resetSecondStep({ userId: other.id, password }),
    await invitePerson({ email, name: 'Test Person', role: 'admin', password }),
  ]) {
    expect(answer).toMatchObject({ fields: { password: 'This is not your password.' } })
  }
  expect(sql(`select status from auth.mfa_factors where user_id = '${other.id}'`)).toBe('verified')
  expect(accountOf(email)).toBe('')
})

test('30 changes in ten minutes, then it stops', { retry: 2 }, async () => {
  const boss = await makePerson('admin')
  await logInWithApp(boss)
  const [userId, password] = [randomUUID(), 'not the password']
  const actions = {
    'staff.set_account': () =>
      setAccount({ userId, role: 'maintainer', status: 'active', password }),
    'staff.reset_second_step': () => resetSecondStep({ userId, password }),
    'staff.invite': () =>
      invitePerson({ email: newEmail(), name: 'Test Person', role: 'maintainer', password }),
  }
  for (const [name, send] of Object.entries(actions)) {
    await spendTries({ key: `${name}:${boss.id}`, max: 30, seconds: 600 })
    expect(await send(), name).toMatchObject({ problem: 'invalid' })
    expect(await send(), name).toMatchObject({ problem: 'too_many' })
  }
})

test('an invited person chooses a password and has the role', async () => {
  const boss = await makePerson('admin')
  await logInWithApp(boss)
  const email = newEmail()
  const invite = (to: string) =>
    invitePerson({
      email: to,
      name: 'Test Person',
      role: 'writer',
      writerFrom: 'community',
      password: boss.password,
    })
  expect(await invite(email)).toMatchObject({ ok: true })
  expect(accountRow({ id: accountOf(email) })).toBe('writer|active')
  expect(await everybody()).toContainEqual(
    expect.objectContaining({ email, role: 'writer', writerFrom: 'community', confirmed: false }),
  )
  expect(await invite(boss.email)).toMatchObject({ problem: 'invalid' })

  browser.cookies.clear()
  const token = await emailToken('invite', email)
  await expect(openEmailLink({ type: 'invite', token })).rejects.toBeDefined()
  await expect(chooseNewPassword({ password: randomUUID() })).rejects.toBeDefined()
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'writer', email })
})

test('a stranger who asked for access with that email first gets nothing from the invite', async () => {
  const boss = await makePerson('admin')
  const stranger = { email: newEmail(), password: randomUUID() }
  await emailToken('signup', stranger.email, stranger.password)
  const id = accountOf(stranger.email)
  sql(`update public.staff_accounts set display_name = 'A Joke' where user_id = '${id}'`)
  await logInWithApp(boss)
  expect(
    await invitePerson({
      email: stranger.email,
      name: 'Test Person',
      role: 'maintainer',
      password: boss.password,
    }),
  ).toMatchObject({ ok: true })
  expect(sql(`select display_name from public.staff_accounts where user_id = '${id}'`)).toBe(
    'Test Person',
  )
  browser.cookies.clear()
  const token = await emailToken('invite', stranger.email)
  await expect(openEmailLink({ type: 'invite', token })).rejects.toBeDefined()
  // The email is confirmed now, but the new password is not chosen yet.
  await expect(logIn(stranger)).rejects.toMatchObject({ code: 'invalid_credentials' })
})
