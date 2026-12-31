import { randomUUID } from 'node:crypto'
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  askForAccess,
  chooseNewPassword,
  confirmEmail,
  finishSecondStep,
  logIn as sendLogin,
  logOut,
  openEmailLink,
  sendResetLink,
  startSecondStep,
} from '@/features/account/actions'
import { anyStaff, currentAccount, requireStaff } from '@/lib/auth/staff'
import { clientWithCookies, sessionDb, stayCookie } from '@/lib/db/session'
import {
  accountOf,
  appCode,
  emailToken,
  logIn,
  logInWithApp,
  makePerson,
  removePeople,
  spendTries,
  sql,
  tag,
} from '../support/people'
import { browser, later, newAddress } from '../support/request'

const log = vi.spyOn(console, 'error').mockImplementation(() => {})
beforeEach(() => {
  browser.cookies.clear()
  browser.options.clear()
  browser.address = newAddress()
  log.mockClear()
})
afterEach(async () => {
  await Promise.all(later.splice(0))
  // No password, token, code or email ever reaches a log.
  expect(JSON.stringify(log.mock.calls)).not.toMatch(/example\.test|eyJ|password/i)
})
afterAll(removePeople)

const newEmail = () => `test-${tag()}@example.test`
/** Next sends a person on by throwing. */
const goesTo = (address: string) => ({ digest: expect.stringContaining(`;${address};`) as string })
const timed = async <T>(work: () => Promise<T>) => {
  const start = performance.now()
  const answer = await work()
  return { answer, ms: performance.now() - start }
}
/** Redirects count as an answer here, so two of them can be compared. */
const settled = (work: Promise<unknown>) => work.catch((error: unknown) => error)
const sessionCookies = () =>
  [...browser.cookies].filter(([name, value]) => name.startsWith('sb-') && value)
/** Part of the internet does not answer until `mockRestore`. */
const away = (address: RegExp) => {
  const realFetch = globalThis.fetch
  return vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input, init) =>
      address.test(String(input))
        ? Promise.reject(new TypeError('fetch failed'))
        : realFetch(input, init),
    )
}
const login = (values: { email: string; password: string; stay?: boolean; next?: string }) =>
  sendLogin({ stay: false, ...values })

test('login opens the dashboard and never another website', async () => {
  const { email, password } = await makePerson('writer')
  await expect(login({ email, password })).rejects.toMatchObject(goesTo('/dashboard'))
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'writer' })
  const inside = { email, password, next: '/dashboard/settings' }
  await expect(login(inside)).rejects.toMatchObject(goesTo('/dashboard/settings'))
  const outside = { email, password, next: '/\\evil.example/dashboard' }
  await expect(login(outside)).rejects.toMatchObject(goesTo('/dashboard'))
})

// A limit starts to count again at every full minute, and that can be in the middle of a test.
const timing = { retry: 2 }

test(
  'a wrong password, an unknown email and an unconfirmed one get the same answer in the same time',
  timing,
  async () => {
    const known = await makePerson('writer')
    const unconfirmed = { email: newEmail(), password: randomUUID() }
    await emailToken('signup', unconfirmed.email, unconfirmed.password)
    const wrong = await timed(() => login({ email: known.email, password: 'a wrong password' }))
    const unknown = await timed(() => login({ email: newEmail(), password: 'a wrong password' }))
    const early = await timed(() => login(unconfirmed))
    expect(wrong.answer).toMatchObject({ ok: false, problem: 'refused' })
    expect(unknown.answer).toEqual(wrong.answer)
    expect(early.answer).toEqual(wrong.answer)
    // The login server needs 70 ms for one and 1 ms for the other. Waiting hides that.
    for (const { ms } of [wrong, unknown, early]) expect(ms).toBeGreaterThan(690)
    expect(await currentAccount()).toBeNull()
  },
)

test('the login server hears the address of the visitor, and the database gets no secret key', async () => {
  const { email, password } = await makePerson('writer')
  const send = vi.spyOn(globalThis, 'fetch')
  await expect(login({ email, password })).rejects.toMatchObject(goesTo('/dashboard'))
  await currentAccount()
  await settled(sendResetLink({ email }))
  await Promise.all(later)
  const calls = send.mock.calls.map(([input, init]) => ({
    path: new URL(String(input)).pathname,
    headers: new Headers(init?.headers),
  }))
  send.mockRestore()

  const about = (...paths: string[]) => calls.filter(({ path }) => paths.includes(path))
  const auth = about('/auth/v1/token', '/auth/v1/user', '/auth/v1/recover')
  expect(auth).toHaveLength(3)
  for (const { headers } of auth) {
    expect(headers.get('sb-forwarded-for')).toBe(browser.address)
    // The login server believes the address only together with this key.
    expect(headers.get('apikey')).toBe(process.env.SUPABASE_SECRET_KEY)
  }
  const rows = about('/rest/v1/staff_accounts')
  expect(rows).toHaveLength(1)
  for (const { headers } of rows) {
    expect(headers.get('sb-forwarded-for')).toBeNull()
    expect(headers.get('apikey')).toBe(process.env.SUPABASE_PUBLISHABLE_KEY)
  }
})

test('login stops after five tries for one email, whether it exists or not', timing, async () => {
  for (const email of [(await makePerson('writer')).email, newEmail()]) {
    const tries = await Promise.all(
      Array.from({ length: 6 }, () => login({ email, password: 'a wrong password' })),
    )
    const problems = tries.map((answer) => !answer.ok && answer.problem).sort()
    expect(problems).toEqual([...Array(5).fill('refused'), 'too_many'])
  }
})

test('the session cookies are for our server only, and end with the browser unless asked', async () => {
  const { email, password } = await makePerson('writer')
  await expect(login({ email, password })).rejects.toBeDefined()
  const session = () => [...browser.options].filter(([name]) => name.startsWith('sb-'))
  expect(session().length).toBeGreaterThan(0)
  for (const [, options] of session()) {
    expect(options).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/', secure: false })
    expect(options).not.toHaveProperty('maxAge')
  }
  expect(browser.cookies.get(stayCookie)).toBeFalsy()

  browser.options.clear()
  await expect(login({ email, password, stay: true })).rejects.toBeDefined()
  for (const [, options] of session()) expect(options).toHaveProperty('maxAge')
  expect(browser.options.get(stayCookie)).toMatchObject({ httpOnly: true, sameSite: 'lax' })
})

test('the live site marks the cookies as secure', async () => {
  const { env } = await import('@/lib/env')
  const here = env.NEXT_PUBLIC_SITE_URL
  env.NEXT_PUBLIC_SITE_URL = 'https://club.example'
  const set: object[] = []
  const cookies: Parameters<typeof clientWithCookies>[0] = {
    getAll: () => [],
    setAll: (list) => void set.push(...list.map(({ options }) => options)),
  }
  const db = clientWithCookies(cookies, browser.address)
  const { email, password } = await makePerson('writer')
  await db.auth.signInWithPassword({ email, password })
  env.NEXT_PUBLIC_SITE_URL = here
  expect(set.length).toBeGreaterThan(0)
  for (const options of set) expect(options).toMatchObject({ secure: true, httpOnly: true })
})

test(
  'asking for access says the same for a new and a known email, in the same time',
  timing,
  async () => {
    const values = { name: 'Test Person', askedFor: 'maintainer' as const, password: randomUUID() }
    const known = await makePerson('writer')
    const email = newEmail()
    const first = await timed(() => settled(askForAccess({ ...values, email })))
    const second = await timed(() => settled(askForAccess({ ...values, email: known.email })))
    const again = await timed(() => settled(askForAccess({ ...values, email })))
    for (const { answer } of [first, second, again]) {
      expect(answer).toMatchObject(goesTo('/login/sent'))
    }
    for (const { ms } of [first, second, again]) expect(ms).toBeGreaterThan(1490)

    const id = accountOf(email)
    const row = `select display_name, asked_for, status, role is null from public.staff_accounts where user_id = '${id}'`
    expect(sql(row)).toBe('Test Person|maintainer|pending|t')

    const asBoss = { ...values, email: newEmail(), askedFor: 'admin' as 'writer' }
    expect(await askForAccess(asBoss)).toMatchObject({ fields: { askedFor: 'Choose one.' } })
    const short = { ...values, email: newEmail(), password: 'short' }
    expect(await askForAccess(short)).toMatchObject({ fields: { password: expect.any(String) } })
  },
)

test('a reset says the same for a known and an unknown email', timing, async () => {
  const known = await makePerson('writer')
  for (const email of [known.email, newEmail()]) {
    expect(await settled(sendResetLink({ email }))).toMatchObject(goesTo('/login/sent'))
  }
  // The login server is only asked after the answer, so nobody can measure it.
  expect(later).toHaveLength(2)
  // Three an hour. The one after a second is refused by the login server, and nobody can see that.
  for (let i = 0; i < 2; i++) {
    expect(await settled(sendResetLink({ email: known.email }))).toMatchObject(
      goesTo('/login/sent'),
    )
  }
  expect(await sendResetLink({ email: known.email })).toMatchObject({ problem: 'too_many' })
})

test('when the email service fails, nobody can see it', async () => {
  const realFetch = globalThis.fetch
  const broken = vi
    .spyOn(globalThis, 'fetch')
    .mockImplementation(async (input, init) =>
      /auth\/v1\/(signup|recover)/.test(String(input))
        ? Response.json({ code: 'unexpected_failure', message: 'hook failed' }, { status: 500 })
        : realFetch(input, init),
    )
  const values = { name: 'Test Person', askedFor: 'writer' as const, password: randomUUID() }
  const asked = await settled(askForAccess({ ...values, email: newEmail() }))
  const reset = await settled(sendResetLink({ email: newEmail() }))
  await Promise.all(later)
  broken.mockRestore()
  expect(asked).toMatchObject(goesTo('/login/sent'))
  expect(reset).toMatchObject(goesTo('/login/sent'))
  expect(log).toHaveBeenCalledTimes(2)
})

test('the person who opens the email decides the password, not the stranger who asked', async () => {
  const email = newEmail()
  const token = await emailToken('signup', email, 'the password of a stranger')
  const mine = randomUUID()
  await expect(confirmEmail({ token, password: mine })).rejects.toMatchObject(goesTo('/dashboard'))
  expect(await currentAccount()).toMatchObject({ email, status: 'pending', role: null })
  await expect(requireStaff(anyStaff)).rejects.toMatchObject({ problem: 'not_allowed' })
  await expect(logIn({ email, password: 'the password of a stranger' })).rejects.toBeDefined()
  await logIn({ email, password: mine })

  browser.cookies.clear()
  expect(await confirmEmail({ token, password: mine })).toMatchObject({ problem: 'refused' })
  expect(await currentAccount()).toBeNull()
})

test('confirming with the same password works too', async () => {
  const email = newEmail()
  const password = randomUUID()
  const token = await emailToken('signup', email, password)
  await expect(confirmEmail({ token, password })).rejects.toMatchObject(goesTo('/dashboard'))
})

test('a reset link works once, sets a new password and ends the other sessions', async () => {
  const person = await makePerson('writer')
  await logIn(person)
  const other = new Map(browser.cookies)
  browser.cookies.clear()

  const token = await emailToken('recovery', person.email)
  const link = { type: 'recovery' as const, token }
  await expect(openEmailLink(link)).rejects.toMatchObject(goesTo('/reset-password'))
  expect(await chooseNewPassword({ password: person.password })).toMatchObject({
    fields: { password: expect.stringContaining('old password') },
  })
  const password = randomUUID()
  await expect(chooseNewPassword({ password })).rejects.toMatchObject(goesTo('/dashboard'))
  expect(await requireStaff(anyStaff)).toMatchObject({ email: person.email })

  browser.cookies.clear()
  expect(await openEmailLink(link)).toMatchObject({ problem: 'refused' })
  for (const [name, value] of other) browser.cookies.set(name, value)
  expect(await currentAccount()).toBeNull()
  await expect(logIn(person)).rejects.toBeDefined()
  await logIn({ email: person.email, password })
})

test('a normal session cannot set a new password without the old one', async () => {
  const person = await makePerson('writer')
  expect(await chooseNewPassword({ password: randomUUID() })).toMatchObject({ problem: 'login' })
  await logIn(person)
  expect(await chooseNewPassword({ password: randomUUID() })).toMatchObject({ problem: 'refused' })

  await expect(
    openEmailLink({ type: 'recovery', token: await emailToken('recovery', person.email) }),
  ).rejects.toBeDefined()
  vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 31 * 60_000 })
  const late = await chooseNewPassword({ password: randomUUID() })
  vi.useRealTimers()
  expect(late).toMatchObject({ problem: 'refused' })
})

test('a stolen mailbox is not enough when there is an authenticator app', async () => {
  const person = await makePerson('admin')
  const secret = await logInWithApp(person)
  browser.cookies.clear()
  const token = await emailToken('recovery', person.email)
  await expect(openEmailLink({ type: 'recovery', token })).rejects.toBeDefined()
  await expect(requireStaff(anyStaff)).rejects.toMatchObject({ problem: 'second_step' })
  const password = randomUUID()
  expect(await chooseNewPassword({ password })).toMatchObject({
    fields: { code: 'Write the code from your authenticator app.' },
  })
  expect(await chooseNewPassword({ password, code: '000000' })).toMatchObject({
    fields: { code: expect.stringContaining('wrong') },
  })
  await expect(chooseNewPassword({ password, code: appCode(secret) })).rejects.toBeDefined()
  expect(await requireStaff(anyStaff)).toMatchObject({ role: 'admin' })
})

const start = ({ password }: { password: string }) => startSecondStep({ password })

test('an admin sets up the app, enters its code and is in', async () => {
  const person = await makePerson('admin')
  expect(await start(person)).toMatchObject({ problem: 'login' })
  await logIn(person)
  expect(await finishSecondStep({ code: '123456' })).toMatchObject({ problem: 'refused' })
  await start(person)
  const started = await start(person)
  if (!started.ok) throw new Error(started.message)
  expect(started.data.picture).toMatch(/^data:image\/svg\+xml/)
  expect(await finishSecondStep({ code: '12 34' })).toMatchObject({ problem: 'invalid' })
  expect(await finishSecondStep({ code: '000000' })).toMatchObject({
    fields: { code: expect.any(String) },
  })
  const code = appCode(started.data.secret)
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`
  await expect(finishSecondStep({ code: spaced, next: '/dashboard/people' })).rejects.toMatchObject(
    goesTo('/dashboard/people'),
  )
  expect(await requireStaff(anyStaff)).toMatchObject({ secondStep: true })
  expect(await start(person)).toMatchObject({ problem: 'refused' })
  // Checking the password opened a session each time. They are closed again.
  expect(sql(`select count(*) from auth.sessions where user_id = '${person.id}'`)).toBe('1')
})

test(
  'a session alone cannot add an app, and cannot guess the password for it',
  timing,
  async () => {
    const person = await makePerson('admin')
    await logIn(person)
    for (let i = 0; i < 5; i++) {
      expect(await start({ password: 'not the password' })).toMatchObject({
        fields: { password: expect.any(String) },
      })
    }
    expect(sql(`select count(*) from auth.mfa_factors where user_id = '${person.id}'`)).toBe('0')
    expect(await start(person)).toMatchObject({ problem: 'too_many' })
  },
)

test('five wrong codes a minute, then it stops', timing, async () => {
  const person = await makePerson('admin')
  await logIn(person)
  await start(person)
  for (let i = 0; i < 5; i++) {
    expect(await finishSecondStep({ code: '000000' })).toMatchObject({ problem: 'invalid' })
  }
  expect(await finishSecondStep({ code: '000000' })).toMatchObject({ problem: 'too_many' })
})

test('twenty codes an hour, then it stops', timing, async () => {
  const person = await makePerson('admin')
  await logIn(person)
  await start(person)
  await spendTries({ key: `account.code:3600:${person.id}`, max: 20, seconds: 3600 })
  expect(await finishSecondStep({ code: '000000' })).toMatchObject({ problem: 'invalid' })
  expect(await finishSecondStep({ code: '000000' })).toMatchObject({
    problem: 'too_many',
    message: expect.stringContaining('hour'),
  })
})

test(
  'one address has 50 logins and 60 links a minute, a whole campus may share it',
  timing,
  async () => {
    const address = `address:${browser.address}`
    const wrong = () => login({ email: newEmail(), password: 'a wrong password' })
    const token = 'aaaaaaaaaaaaaaaaaaaa'
    const lists = [
      { name: 'login', max: 50, send: wrong },
      { name: 'account.link', max: 60, send: () => openEmailLink({ type: 'recovery', token }) },
      {
        name: 'account.confirm',
        max: 60,
        send: () => confirmEmail({ token, password: randomUUID() }),
      },
    ]
    for (const { name, max, send } of lists) {
      await spendTries({ key: `${name}:${address}`, max, seconds: 60 })
      expect(await send(), name).toMatchObject({ problem: 'refused' })
      expect(await send(), name).toMatchObject({ problem: 'too_many' })
    }
  },
)

test('waiting and switched-off accounts cannot set up an app', async () => {
  for (const person of [await makePerson(null), await makePerson('writer', 'disabled')]) {
    await logIn(person)
    expect(await start(person)).toMatchObject({ problem: 'not_allowed' })
  }
})

test('log out ends this session, log out everywhere ends all of them', async () => {
  const person = await makePerson('writer')
  const open = `select count(*) from auth.sessions where user_id = '${person.id}'`
  await logIn(person)
  await logIn(person)
  await logIn(person)
  expect(await logOut({ everywhere: false })).toMatchObject({ ok: true })
  expect(sessionCookies()).toEqual([])
  expect(sql(open)).toBe('2')
  await logIn(person)
  expect(await logOut({ everywhere: true })).toMatchObject({ ok: true })
  expect(sql(open)).toBe('0')
  expect((await (await sessionDb()).auth.getSession()).data.session).toBeNull()
})

test('log out is true even when the login server or everything is away', async () => {
  const person = await makePerson('writer')
  const open = `select count(*) from auth.sessions where user_id = '${person.id}'`
  await logIn(person)
  await logIn(person)
  const noLoginServer = away(/auth\/v1/)
  expect(await logOut({ everywhere: true })).toMatchObject({ ok: true })
  noLoginServer.mockRestore()
  expect(sessionCookies()).toEqual([])
  expect(sql(open)).toBe('0')

  for (const everywhere of [false, true]) {
    await logIn(person)
    const nothing = away(/./)
    const answer = await logOut({ everywhere })
    nothing.mockRestore()
    expect(sessionCookies()).toEqual([])
    // Only this device is sure now, and nobody should believe more than that.
    expect(answer).toMatchObject(
      everywhere
        ? { problem: 'login', message: expect.stringContaining('other devices') }
        : { ok: true },
    )
  }
})
