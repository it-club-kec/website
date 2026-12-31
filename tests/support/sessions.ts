import { createServerClient } from '@supabase/ssr'
import type { BrowserContext, Page } from '@playwright/test'
import { appCode, type Person } from './accounts'

/** Logs in without the login page, so only the tests of that page spend its tries. */
export async function openSession(context: BrowserContext, person: Person, withApp = false) {
  const jar = new Map<string, string>()
  const { SUPABASE_URL = '', SUPABASE_PUBLISHABLE_KEY = '', PORT = '3100' } = process.env
  const { auth } = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => {
        for (const { name, value } of list) {
          if (value) jar.set(name, value)
          else jar.delete(name)
        }
      },
    },
  })
  const { error } = await auth.signInWithPassword(person)
  if (error) throw error
  if (withApp) {
    const app = await auth.mfa.enroll({ factorType: 'totp' })
    if (app.error) throw app.error
    const code = appCode(app.data.totp.secret)
    const entered = await auth.mfa.challengeAndVerify({ factorId: app.data.id, code })
    if (entered.error) throw entered.error
  }
  const url = `http://localhost:${PORT}`
  await context.addCookies([...jar].map(([name, value]) => ({ name, value, url })))
}

export async function fillLogin(page: Page, { email, password }: Omit<Person, 'id'>) {
  await page.getByLabel('College email').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Open the dashboard' }).click()
}

/** On the page "Set up the second step". */
export async function setUpApp(page: Page, { password }: Pick<Person, 'password'>) {
  await page.getByLabel('Your password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Show the picture' }).click()
  const secret = (await page.getByText(/^[A-Z2-7]{32}$/).textContent()) ?? ''
  await page.getByLabel('Code from your authenticator app').fill(appCode(secret))
  await page.getByRole('button', { name: 'Go on' }).click()
}
