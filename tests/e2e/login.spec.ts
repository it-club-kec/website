import AxeBuilder from '@axe-core/playwright'
import type { BrowserContext, Page } from '@playwright/test'
import { accountOf, appCode, emailToken, makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { fillLogin, openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

const button = (page: Page, name: string) => page.getByRole('button', { name })
const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
// The page somebody came from is still there, hidden, and has the same fields.
const emailField = (page: Page) => page.getByRole('textbox', { name: 'College email' })
const password = (page: Page, label = 'Password') => page.getByLabel(label, { exact: true })
const sessionCookies = async (context: BrowserContext) =>
  (await context.cookies()).filter(({ name }) => name.startsWith('sb-'))

test.afterAll(removePeople)

test('@db a wrong password says so, the right one opens the dashboard, and nothing stays in the field', async ({
  page,
}) => {
  const person = await makePerson('writer')
  await page.goto('/login')
  await fillLogin(page, { ...person, password: 'a wrong password' })
  await expect(page.getByRole('alert').first()).toContainText('do not match')
  await expect(page.getByLabel('College email')).toHaveValue(person.email)

  await fillLogin(page, person)
  await expect(heading(page, 'Hello, writer')).toBeVisible()
  await expect(page).toHaveURL('/dashboard')
  expect(
    await page
      .locator('input[type=password]')
      .evaluateAll((all) => all.map((input) => (input as HTMLInputElement).value).join('')),
  ).toBe('')
  await page.goBack()
  // Whoever is logged in has no business on the login page.
  await expect(page).toHaveURL('/dashboard')
})

test('@db login never leads to another website', async ({ page }) => {
  const person = await makePerson('writer')
  for (const next of [
    '//evil.example',
    '/\\evil.example',
    'https:evil.example',
    '/%09/evil.example',
  ]) {
    await page.context().clearCookies()
    await page.goto(`/login?next=${encodeURIComponent(next)}`)
    await fillLogin(page, person)
    await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/dashboard$/)
  }
})

test('@db a next page that is far too long is ignored', async ({ page }) => {
  await page.goto(`/login?next=${encodeURIComponent(`/dashboard/${'a'.repeat(3000)}`)}`)
  await fillLogin(page, await makePerson('writer'))
  await expect(page).toHaveURL('/dashboard')
})

test('@db the session cookie is hidden from scripts and ends with the browser unless asked', async ({
  page,
  context,
}) => {
  const person = await makePerson('writer')
  await page.goto('/login')
  await fillLogin(page, person)
  await expect(page).toHaveURL('/dashboard')
  const cookies = await sessionCookies(context)
  expect(cookies.length).toBeGreaterThan(0)
  for (const cookie of cookies) {
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Lax', expires: -1 })
  }
  expect(await page.evaluate(() => document.cookie)).not.toContain('sb-')

  await context.clearCookies()
  await page.goto('/login')
  await page.getByLabel('Keep me logged in').check()
  await fillLogin(page, person)
  await expect(page).toHaveURL('/dashboard')
  for (const { expires } of await sessionCookies(context)) {
    expect(expires).toBeGreaterThan(Date.now() / 1000 + 24 * 3600)
  }
})

test('@db an admin sets up the second step, and needs its code at the next login', async ({
  page,
}) => {
  const person = await makePerson('admin')
  await page.goto('/login')
  await fillLogin(page, person)
  await expect(heading(page, 'Set up the second step')).toBeVisible()
  await password(page, 'Your password').fill('a wrong password')
  await button(page, 'Show the picture').click()
  await expect(page.getByText('This is not your password.')).toBeVisible()
  await password(page, 'Your password').fill(person.password)
  await button(page, 'Show the picture').click()
  await expect(page.getByRole('img', { name: 'QR code' })).toBeVisible()
  const secret = (await page.getByText(/^[A-Z2-7]{32}$/).textContent()) ?? ''
  const code = page.getByLabel('Code from your authenticator app')
  await code.fill('000000')
  await button(page, 'Go on').click()
  await expect(page.getByText('This code is wrong or too old')).toBeVisible()
  await code.fill(appCode(secret))
  await button(page, 'Go on').click()
  await expect(page).toHaveURL('/dashboard')
  await expect.poll(() => page.content()).not.toContain(secret)

  await page.context().clearCookies()
  await page.goto('/dashboard')
  await expect(page).toHaveURL('/login?next=%2Fdashboard')
  await fillLogin(page, person)
  await expect(heading(page, 'Enter your code')).toBeVisible()
  await page.goto('/dashboard')
  await expect(heading(page, 'Enter your code')).toBeVisible()
  await code.fill(appCode(secret))
  await button(page, 'Go on').click()
  await expect(page).toHaveURL('/dashboard')
})

test('@db ask for access, confirm the email, wait', async ({ page }) => {
  const email = `test-${tag()}@example.test`
  await page.goto('/sign-up')
  await page.getByLabel('Full name').fill('Test Person')
  await page.getByLabel('College email').fill(email)
  await page.getByLabel('What will you do?').selectOption('writer')
  await password(page).fill('short')
  await button(page, 'Send request').click()
  await expect(page.getByText('Write at least 12 characters.')).toBeVisible()
  await password(page).fill('a long password 1')
  await button(page, 'Send request').click()
  await expect(heading(page, 'Check your email')).toBeVisible()
  expect(accountOf(email)).not.toBe('')

  const token = await emailToken('signup', email, 'a long password 1')
  const asked: string[] = []
  page.on('request', (request) => asked.push(request.url(), request.headers()['referer'] ?? ''))
  await page.goto(`/login/confirm#type=signup&token=${token}`)
  // Looking at the page uses nothing up: a mail program may do that too.
  await expect(heading(page, 'Confirm your email')).toBeVisible()
  await page.reload()
  await password(page).fill('a long password 1')
  await button(page, 'Confirm my email').click()
  await expect(heading(page, 'Waiting for approval')).toBeVisible()
  expect(page.url()).not.toContain('token')
  expect(asked.join()).not.toContain(token)
  await page.goto('/dashboard')
  await expect(page).toHaveURL('/login/waiting')

  await button(page, 'Log out').click()
  await expect(page).toHaveURL('/login')
  expect(await sessionCookies(page.context())).toEqual([])
})

test('@db forgot the password, choose a new one, and the other device is logged out', async ({
  page,
  browser,
}) => {
  const person = await makePerson('writer')
  const elsewhere = await browser.newContext()
  await openSession(elsewhere, person)
  const other = await elsewhere.newPage()
  await other.goto('/dashboard')
  await expect(heading(other, 'Hello, writer')).toBeVisible()

  await page.goto('/login')
  await page.getByRole('link', { name: 'Forgot password' }).click()
  await expect(heading(page, 'Reset your password')).toBeVisible()
  await emailField(page).fill(person.email)
  await button(page, 'Send the link').click()
  await expect(heading(page, 'Check your email')).toBeVisible()

  // The page answers before it sends, and a newer link makes ours useless.
  const sent = `select recovery_sent_at is not null from auth.users where id = '${person.id}'`
  await expect.poll(() => sql(sent)).toBe('t')
  const token = await emailToken('recovery', person.email)
  await page.goto(`/reset-password#type=recovery&token=${token}`)
  await button(page, 'Go on').click()
  await expect(page.getByText(person.email)).toBeVisible()
  expect(page.url()).not.toContain('token')
  await password(page, 'New password').fill('a new long password')
  await button(page, 'Save the password').click()
  await expect(page).toHaveURL('/dashboard')

  await other.reload()
  await expect(other).toHaveURL('/login?next=%2Fdashboard')
  await elsewhere.close()

  await page.context().clearCookies()
  await page.goto(`/reset-password#type=recovery&token=${token}`)
  await button(page, 'Go on').click()
  await expect(page.getByRole('alert').first()).toContainText('used already')
})

test('@db a switched-off account sees why, and gets no further', async ({ page, context }) => {
  await openSession(context, await makePerson('admin', 'disabled'))
  await page.goto('/dashboard')
  await expect(heading(page, 'Account switched off')).toBeVisible()
  await page.goto('/login/code')
  await expect(page).toHaveURL('/login/waiting')
})

test('@db login works with the keyboard alone', async ({ page }) => {
  const person = await makePerson('writer')
  await page.goto('/login')
  await page.getByLabel('College email').focus()
  await page.keyboard.type(person.email)
  await page.keyboard.press('Tab')
  await page.keyboard.type(person.password)
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Keep me logged in')).toBeFocused()
  await page.keyboard.press('Space')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Forgot password' })).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/dashboard')
})

test('an incomplete or old link says so', async ({ page }) => {
  for (const address of ['/login/confirm', '/reset-password', '/reset-password#type=x&token=y']) {
    await page.goto('about:blank')
    await page.goto(address)
    await expect(heading(page, 'Link expired')).toBeVisible()
  }
})

test('@db no answer for staff may be kept, and none leaks the way in', async ({
  page,
  request,
}) => {
  for (const address of [
    '/login',
    '/sign-up',
    '/forgot-password',
    '/reset-password',
    '/dashboard',
  ]) {
    const answer = await request.get(address, { maxRedirects: 0 })
    expect(answer.headers()['cache-control'], address).toBe('private, no-store')
    expect(answer.status(), address).toBe(address === '/dashboard' ? 307 : 200)
  }
  const posted = page.waitForResponse((answer) => answer.request().method() === 'POST')
  await page.goto('/login')
  await fillLogin(page, { email: `test-${tag()}@example.test`, password: 'a wrong password' })
  expect((await posted).headers()['cache-control']).toContain('no-store')
})

const pages = [
  '/login',
  '/sign-up',
  '/forgot-password',
  '/login/sent',
  '/login/confirm#type=signup&token=aaaaaaaaaaaaaaaaaaaa',
  '/reset-password#type=recovery&token=aaaaaaaaaaaaaaaaaaaa',
  '/reset-password',
]

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the login pages have no accessibility problems in the ${colorScheme} theme`, async ({
    page,
  }) => {
    test.slow()
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    for (const address of pages) {
      await page.goto('about:blank')
      await page.goto(address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations, address).toEqual([])
    }
  })
}

test('the login pages fit on a 320 px screen, also with text at 200%', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const address of pages) {
    await page.goto('about:blank')
    await page.goto(address)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    const tooWide = () =>
      page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(await tooWide(), address).toBeLessThanOrEqual(0)
    await page.addStyleTag({ content: 'html { font-size: 32px }' })
    expect(await tooWide(), `${address} with large text`).toBeLessThanOrEqual(0)
  }
})
