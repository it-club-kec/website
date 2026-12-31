import 'server-only'
import { type AuthError, isAuthApiError } from '@supabase/supabase-js'
import { ActionProblem } from '@/lib/action-result'
import type { Account } from '@/lib/auth/staff'
import { oneTimeDb } from '@/lib/db/one-time'
import { sessionDb, type SessionDb } from '@/lib/db/session'

/**
 * Never shows the words of the login server, because they can say whether an account exists.
 * `known` are the codes that mean something to the person. Everything else is our problem.
 */
export function stopOn(error: AuthError | null, known: Record<string, ActionProblem>) {
  if (!error) return
  if (error.status === 429) throw new ActionProblem('too_many')
  throw (isAuthApiError(error) && error.code && known[error.code]) || error
}

export const wrongCode = () =>
  new ActionProblem('invalid', undefined, {
    code: 'This code is wrong or too old. Use the newest one.',
  })

export const noCode = () =>
  new ActionProblem('invalid', undefined, {
    code: 'Write the code from your authenticator app.',
  })

export const tooEasy = () =>
  new ActionProblem('invalid', undefined, {
    password: 'This password is too easy to guess. Use a longer one.',
  })

export const passwordProblems = () => ({
  weak_password: tooEasy(),
  same_password: new ActionProblem('invalid', undefined, {
    password: 'This is your old password. Choose a new one.',
  }),
})

export async function enterCode({ auth }: Pick<SessionDb, 'auth'>, code: string) {
  const { data } = await auth.mfa.listFactors()
  const app = data?.totp[0] ?? data?.all.find(({ status }) => status === 'unverified')
  if (!app) throw new ActionProblem('refused', 'Start again and scan the new picture.')
  const { error } = await auth.mfa.challengeAndVerify({ factorId: app.id, code })
  stopOn(error, { mfa_verification_failed: wrongCode() })
}

/**
 * The only way to check a password is to log in with it. This does it in memory and gives that new session.
 * Whoever calls it has to use the session or end it.
 */
export async function logInAgain(email: string, password: string, field: string) {
  const db = await oneTimeDb()
  const { error } = await db.auth.signInWithPassword({ email, password })
  stopOn(error, {
    invalid_credentials: new ActionProblem('invalid', undefined, {
      [field]: 'This is not your password.',
    }),
  })
  return db
}

/** For steps that a session left open on a computer must not be enough for. */
export async function checkPassword({ email }: Account, password: string) {
  const { auth } = await logInAgain(email, password, 'password')
  await auth.signOut({ scope: 'local' })
}

const halfAnHour = 30 * 60

/**
 * True for a while after a link from an email was opened. Only then a new password needs no old one.
 * Call it after `currentAccount`, which lets the login server check the token this reads.
 */
export async function cameByEmail() {
  const { data } = await (await sessionDb()).auth.mfa.getAuthenticatorAssuranceLevel()
  return Boolean(
    data?.currentAuthenticationMethods.some(
      (used) =>
        typeof used === 'object' &&
        used.method === 'otp' &&
        Date.now() / 1000 - used.timestamp < halfAnHour,
    ),
  )
}
