import { sessionDb } from '@/lib/db/session'
import { withinLimits, type Limit } from '@/lib/limits'
import { appCode } from './accounts'
import { browser } from './request'

export { accountOf, appCode, emailToken, makePerson, removePeople, type Person } from './accounts'
export { sql, tag } from './sql'

export async function logIn(person: { email: string; password: string }) {
  browser.cookies.clear()
  const db = await sessionDb()
  const { error } = await db.auth.signInWithPassword(person)
  if (error) throw error
}

export async function passSecondStep() {
  const { mfa } = (await sessionDb()).auth
  const factor = await mfa.enroll({ factorType: 'totp' })
  if (factor.error) throw factor.error
  const code = appCode(factor.data.totp.secret)
  const { error } = await mfa.challengeAndVerify({ factorId: factor.data.id, code })
  if (error) throw error
  return factor.data.totp.secret
}

const secrets = new Map<string, string>()

/** The first time it sets the app up, and after that it only enters the code. */
export async function logInWithApp(person: { email: string; password: string }) {
  await logIn(person)
  const { mfa } = (await sessionDb()).auth
  const { data } = await mfa.listFactors()
  const [app] = data?.totp ?? []
  const secret = app && secrets.get(person.email)
  if (!secret) {
    const made = await passSecondStep()
    secrets.set(person.email, made)
    return made
  }
  const { error } = await mfa.challengeAndVerify({ factorId: app.id, code: appCode(secret) })
  if (error) throw error
  return secret
}

/** Leaves one try of a limit, so a test needs two calls to see where it ends. */
export const spendTries = (limit: Limit) =>
  Promise.all(Array.from({ length: limit.max - 1 }, () => withinLimits([limit])))

/** A second browser: runs `work` with other cookies and then goes back. */
export async function elsewhere<T>(work: () => Promise<T>) {
  const here = new Map(browser.cookies)
  browser.cookies.clear()
  const answer = await work()
  const there = new Map(browser.cookies)
  become(here)
  return { answer, there }
}
export function become(cookies: Map<string, string>) {
  browser.cookies.clear()
  for (const [name, value] of cookies) browser.cookies.set(name, value)
}

/** What the browser holds now. It runs for up to an hour, whatever happens to the session. */
export const token = async () =>
  (await (await sessionDb()).auth.getSession()).data.session!.access_token
