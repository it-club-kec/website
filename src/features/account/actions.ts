'use server'

import { cookies } from 'next/headers'
import { redirect, RedirectType } from 'next/navigation'
import { after } from 'next/server'
import { setTimeout as wait } from 'node:timers/promises'
import type { z } from 'zod'
import { accountAction, publicAction } from '@/lib/action'
import { ActionProblem, type ActionResult } from '@/lib/action-result'
import { dashboardPath } from '@/lib/auth/dashboard-path'
import { oneTimeDb } from '@/lib/db/one-time'
import { sessionDb, stayCookie } from '@/lib/db/session'
import { env } from '@/lib/env'
import { logProblem } from '@/lib/log'
import {
  cameByEmail,
  checkPassword,
  enterCode,
  noCode,
  passwordProblems,
  stopOn,
  tooEasy,
} from './login-server'
import {
  askSchema,
  codeSchema,
  confirmSchema,
  emailLinkSchema,
  logInSchema,
  logOutSchema,
  newPasswordSchema,
  resetSchema,
  startSchema,
} from './schema'

const hour = 60 * 60

/** An unknown email fails in 1 ms, a wrong password in 70. So every failure takes this long. */
const failedLoginTakes = 700
/** Long enough to hear about a weak password. The rest, such as the email, goes on after the answer. */
const askingTakes = 1_500

export const logIn = publicAction({
  name: 'login',
  input: logInSchema,
  limits: ({ email }, address) => [
    { key: `email:${email}`, max: 5, seconds: 60 },
    { key: `address:${address}`, max: 50, seconds: 60 },
  ],
  run: async ({ values: { email, password, stay, next } }) => {
    const started = Date.now()
    const store = await cookies()
    if (stay) {
      const secure = env.NEXT_PUBLIC_SITE_URL.startsWith('https:')
      store.set(stayCookie, '1', {
        httpOnly: true,
        sameSite: 'lax',
        secure,
        maxAge: 400 * 24 * hour,
      })
    } else store.delete(stayCookie)

    const { error } = await (await sessionDb()).auth.signInWithPassword({ email, password })
    if (error) await wait(started + failedLoginTakes - Date.now())
    // The same words for both. A stranger could ask for access with any email and then see here whether it was new.
    const refused = new ActionProblem(
      'refused',
      'This email and password do not match. If you are new, confirm your email first.',
    )
    stopOn(error, { invalid_credentials: refused, email_not_confirmed: refused })
    redirect(dashboardPath(next))
  },
})

export const askForAccess = publicAction({
  name: 'account.ask',
  input: askSchema,
  limits: ({ email }, address) => [
    { key: `email:${email}`, max: 5, seconds: hour },
    { key: `address:${address}`, max: 300, seconds: hour },
  ],
  run: async ({ values: { name, email, askedFor, password } }) => {
    const data = { name, asked_for: askedFor }
    const { auth } = await oneTimeDb()
    const request = auth.signUp({ email, password, options: { data } })
    after(async () => {
      const { error } = await request
      const expected = ['user_already_exists', 'email_exists', 'over_email_send_rate_limit']
      if (error && !expected.includes(error.code ?? '')) {
        logProblem('account.ask', { code: error.code, status: error.status })
      }
    })
    const [answer] = await Promise.all([
      Promise.race([request, wait(askingTakes)]),
      wait(askingTakes),
    ])
    if (answer?.error?.code === 'weak_password') throw tooEasy()
    redirect('/login/sent')
  },
})

export const sendResetLink = publicAction({
  name: 'account.reset',
  input: resetSchema,
  limits: ({ email }, address) => [
    { key: `email:${email}`, max: 3, seconds: hour },
    { key: `address:${address}`, max: 300, seconds: hour },
  ],
  run: async ({ values: { email } }) => {
    // After the answer, so neither its words nor its speed can say whether there is an account.
    after(async () => {
      const { auth } = await oneTimeDb()
      const { error } = await auth.resetPasswordForEmail(email)
      if (error) logProblem('account.reset', { code: error.code, status: error.status })
    })
    redirect('/login/sent')
  },
})

const linkLimits = (_: unknown, address: string) => [
  { key: `address:${address}`, max: 60, seconds: 60 },
]
const oldLink = () => ({
  otp_expired: new ActionProblem(
    'refused',
    'This link is too old or was used already. Ask for a new one.',
  ),
})

/**
 * The login server keeps the first password that was sent for a new email, and anyone can send one for the
 * email of somebody else. So the person who opens the email decides the password.
 */
export const confirmEmail = publicAction({
  name: 'account.confirm',
  input: confirmSchema,
  limits: linkLimits,
  run: async ({ values: { token, password } }) => {
    const { auth } = await sessionDb()
    stopOn((await auth.verifyOtp({ type: 'signup', token_hash: token })).error, oldLink())
    const { error } = await auth.updateUser({ password })
    const isSet = !error || error.code === 'same_password'
    redirect(isSet ? '/dashboard' : '/reset-password', RedirectType.replace)
  },
})

export const openEmailLink = publicAction({
  name: 'account.link',
  input: emailLinkSchema,
  limits: linkLimits,
  run: async ({ values: { type, token } }) => {
    const { auth } = await sessionDb()
    const { data, error } = await auth.verifyOtp({ type, token_hash: token })
    stopOn(error, oldLink())
    if (type !== 'email_change') redirect('/reset-password', RedirectType.replace)
    // The new and the old address both get a link. The first one alone changes nothing.
    return { isDone: Boolean(data.session) }
  },
})

const codeLimits = [
  { max: 5, seconds: 60 },
  { max: 20, seconds: hour },
]

export const chooseNewPassword = accountAction({
  name: 'account.new_password',
  input: newPasswordSchema,
  limits: codeLimits,
  run: async ({ values: { password, code }, account, db }) => {
    if (!(await cameByEmail())) throw new ActionProblem('refused', 'Ask for a new link first.')
    if (account.hasApp && !account.secondStep) {
      if (!code) throw noCode()
      await enterCode(db, code)
    }
    const { error } = await db.auth.updateUser({ password })
    stopOn(error, passwordProblems())
    redirect('/dashboard', RedirectType.replace)
  },
})

/** Gives the secret once. An app that was never finished is thrown away first. */
export const startSecondStep = accountAction({
  name: 'account.app_start',
  input: startSchema,
  limits: codeLimits,
  run: async ({ values: { password }, account, db: { auth } }) => {
    if (account.status !== 'active') throw new ActionProblem('not_allowed')
    if (account.hasApp)
      throw new ActionProblem('refused', 'You have an app already. Load the page again.')
    await checkPassword(account, password)
    const { data: apps, error } = await auth.mfa.listFactors()
    stopOn(error, {})
    for (const { id } of apps?.all ?? []) {
      stopOn((await auth.mfa.unenroll({ factorId: id })).error, {})
    }
    const app = await auth.mfa.enroll({ factorType: 'totp', issuer: 'KEC IT Club' })
    if (app.error) throw app.error
    return { picture: app.data.totp.qr_code, secret: app.data.totp.secret }
  },
})

export const finishSecondStep = accountAction({
  name: 'account.code',
  input: codeSchema,
  limits: codeLimits,
  run: async ({ values: { code, next }, db }) => {
    await enterCode(db, code)
    redirect(dashboardPath(next))
  },
})

/**
 * Asks only the database, because the login server may be away. Whatever happens, the cookies go:
 * on a shared computer "Log out" has to be true.
 */
export async function logOut(raw: z.input<typeof logOutSchema>): Promise<ActionResult<null>> {
  const everywhere = logOutSchema.safeParse(raw).data?.everywhere ?? false
  const { error } = await (await sessionDb()).rpc('log_out', { p_everywhere: everywhere })
  const store = await cookies()
  for (const { name } of store.getAll()) {
    if (name.startsWith('sb-') || name === stayCookie) store.delete(name)
  }
  if (!error || !everywhere) return { ok: true, data: null }
  return {
    ok: false,
    problem: 'login',
    message:
      'You are logged out here, but maybe not on your other devices. Log in and try it again.',
  }
}
