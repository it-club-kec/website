import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { makePerson, removePeople, accountOf } from '../support/accounts'
import { expect, test } from '../support/browser'
import { fillLogin, openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

test.afterAll(removePeople)

const heading = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const row = (page: Page, email: string) => page.getByRole('listitem').filter({ hasText: email })
/** Accounts of other tests may fill the first page. */
const openPageOf = async (page: Page, email: string) => {
  for (let at = 1; at < 20; at++) {
    await page.goto(`/dashboard/people?page=${at}`)
    await expect(page.getByRole('heading', { name: 'Accounts' })).toBeVisible()
    if (await row(page, email).count()) return
  }
}
const confirm = async (page: Page, password: string, button: string) => {
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Your own password').fill(password)
  await dialog.getByRole('button', { name: button }).click()
}

/** The page before stays in the document, hidden. */
const choose = (page: Page, role: string) =>
  page.getByText(role, { exact: true }).filter({ visible: true }).click()

const adminPages = [
  '/dashboard/people',
  '/dashboard/people/00000000-0000-4000-8000-000000000001',
  '/dashboard/activity',
]

test('@db pages for admins stay closed for everybody else, whatever the address bar says', async ({
  browser,
}) => {
  const secret = await makePerson('writer')
  const visitors = [
    { who: null, shows: 'Log in' },
    { who: await makePerson(null), shows: 'Waiting for approval' },
    { who: await makePerson('admin', 'disabled'), shows: 'Account switched off' },
    { who: await makePerson('admin'), shows: 'Set up the second step' },
    { who: await makePerson('writer'), shows: 'Not part of your role' },
    { who: await makePerson('maintainer'), shows: 'Not part of your role' },
  ]
  for (const { who, shows } of visitors) {
    const context = await browser.newContext()
    if (who) await openSession(context, who, shows !== 'Set up the second step')
    const page = await context.newPage()
    for (const address of adminPages) {
      const answer = await page.goto(address)
      await expect(heading(page, shows), `${address} for ${shows}`).toBeVisible()
      expect(answer?.headers()['cache-control']).toContain('no-store')
      // Not in the page, and not in the data that comes with it either.
      expect(await page.content()).not.toContain(secret.email)
    }
    await context.close()
  }
})

test('@db an admin approves, changes a role with the password, and that person is logged out', async ({
  page,
  context,
  browser,
}) => {
  const boss = await makePerson('admin')
  const person = await makePerson(null)
  await openSession(context, boss, true)
  await page.goto('/dashboard/people')
  await row(page, person.email).getByRole('button', { name: 'Approve' }).click()
  await page.getByRole('dialog').getByText('Events, check-in and Dristi scores').click()
  await confirm(page, 'a wrong password', 'Approve')
  await expect(page.getByText('This is not your password.')).toBeVisible()
  await confirm(page, boss.password, 'Approve')
  await expect(page.getByText('Person approved')).toBeVisible()
  await openPageOf(page, person.email)
  await expect(row(page, person.email)).toContainText('Maintainer')
  await expect(row(page, person.email)).toContainText('Email is on its way')

  const theirs = await browser.newContext()
  await openSession(theirs, person, true)
  const other = await theirs.newPage()
  await other.goto('/dashboard')
  await expect(heading(other, 'Hello, maintainer')).toBeVisible()

  await row(page, person.email)
    .getByRole('link', { name: /^Change / })
    .click()
  await expect(page.getByRole('checkbox')).toHaveCount(8)
  await choose(page, 'Club writer')
  await page.getByRole('button', { name: 'Save' }).click()
  await confirm(page, boss.password, 'Save')
  await expect(page.getByText('Role and rights saved')).toBeVisible()
  await other.reload()
  await expect(other).toHaveURL('/login?next=%2Fdashboard')

  await page.getByRole('button', { name: 'Switch off account' }).click()
  await confirm(page, boss.password, 'Switch off')
  await expect(page.getByRole('button', { name: 'Switch on account' })).toBeVisible()
  await page.getByRole('link', { name: 'All people' }).click()
  await expect(page).toHaveURL('/dashboard/people')
  await openPageOf(page, person.email)
  await expect(row(page, person.email)).toContainText('Switched off')
  await other.goto('/login')
  await fillLogin(other, person)
  await expect(heading(other, 'Account switched off')).toBeVisible()
  await theirs.close()

  await page.goto('/dashboard/activity')
  for (const line of [
    'Test Person let Test Person in as Maintainer',
    'Test Person made Test Person Writer',
    'Test Person switched off the account of Test Person',
  ]) {
    await expect(page.getByText(line).first()).toBeVisible()
  }
})

test('@db an admin invites a person', async ({ page, context }) => {
  const boss = await makePerson('admin')
  await openSession(context, boss, true)
  await page.goto('/dashboard/people')
  await page.getByRole('button', { name: 'Invite a person' }).click()
  await expect(page.getByLabel('Name', { exact: true })).toBeFocused()
  await expect(page.getByLabel('Name', { exact: true })).toBeInViewport()
  const email = `test-${tag()}@example.test`
  await page.keyboard.type('Test Person')
  await page.getByLabel('College email').fill(email)
  await page.getByLabel('Your own password').fill(boss.password)
  await page.getByRole('button', { name: 'Send invite' }).click()
  await expect(page.getByText('Invite sent')).toBeVisible()
  await expect(page.getByLabel('Your own password')).toHaveValue('')
  await openPageOf(page, email)
  await expect(row(page, email)).toContainText('Invited')
  await expect(page.getByLabel('Your own password')).toHaveValue('')
  expect(accountOf(email)).not.toBe('')
})

test('@db single rights are ticked, saved, shown again and written down', async ({
  page,
  context,
}) => {
  const boss = await makePerson('super_admin')
  const [person, admin] = [await makePerson('maintainer'), await makePerson('admin')]
  await openSession(context, boss, true)
  await openPageOf(page, admin.email)
  await expect(row(page, admin.email).getByRole('link', { name: /^Change / })).toBeVisible()
  await openPageOf(page, person.email)
  await row(page, person.email)
    .getByRole('link', { name: /^Change / })
    .click()
  const tick = (name: string) => page.getByRole('checkbox', { name })
  await expect(page.getByRole('radio', { disabled: false })).toHaveCount(6)
  await expect(page.getByRole('checkbox')).toHaveCount(8)
  await expect(tick('Events')).toBeChecked()
  await expect(tick('Events')).toBeEnabled()

  await choose(page, 'Lead writer')
  await expect(tick('Write guides')).toBeChecked()
  await expect(tick('Events')).not.toBeChecked()
  await choose(page, 'Maintainer')
  await tick('Read drafts').focus()
  await page.keyboard.press('Space')
  await page.getByRole('button', { name: 'Back to what the role ticks' }).click()
  await expect(tick('Read drafts')).not.toBeChecked()
  await tick('Read drafts').check()
  await page.getByRole('button', { name: 'Save' }).click()
  await confirm(page, boss.password, 'Save')
  await expect(page.getByText('Role and rights saved')).toBeVisible()
  await page.reload()
  await expect(tick('Read drafts')).toBeChecked()

  await page.getByRole('link', { name: 'All people' }).click()
  await expect(page).toHaveURL('/dashboard/people')
  await openPageOf(page, person.email)
  await expect(row(page, person.email)).toContainText('Maintainer, changed')
  await page.goto('/dashboard/activity')
  await expect(page.getByText('changed the rights of Test Person').first()).toBeVisible()
  await expect(page.getByText('Added: publishing').first()).toBeVisible()
})

test('@db an admin sees the admin roles but cannot choose them, and opens no admin', async ({
  page,
  context,
}) => {
  const boss = await makePerson('admin')
  const [person, other] = [await makePerson('writer'), await makePerson('super_admin')]
  await openSession(context, boss, true)
  await page.goto(`/dashboard/people/${person.id}`)
  for (const name of [/^Admin/, /^Super admin/]) {
    await expect(page.getByRole('radio', { name })).toBeDisabled()
  }
  await expect(page.getByText('Only a super admin can make somebody an admin.')).toBeVisible()
  for (const { id } of [boss, other]) {
    await page.goto(`/dashboard/people/${id}`)
    await expect(page).toHaveURL('/dashboard/people')
  }
  await expect(page.getByRole('radio', { name: /admin/i })).toHaveCount(0)
})

test('@db whoever gives a right with personal data hears that the person has no app yet', async ({
  page,
  context,
}) => {
  const [boss, person] = [await makePerson('admin'), await makePerson('writer')]
  await openSession(context, boss, true)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto(`/dashboard/people/${person.id}`)
  const warning = page.getByRole('alert').filter({ hasText: 'has no authenticator app yet' })
  await expect(page.getByRole('checkbox', { name: 'Events' })).toBeEnabled()
  await expect(warning).toHaveCount(0)
  await page.getByRole('checkbox', { name: 'Events' }).check()
  await expect(warning).toBeVisible()
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
  await page.getByRole('button', { name: 'Save' }).click()
  await confirm(page, boss.password, 'Save')
  await expect(page.getByText('Role and rights saved')).toBeVisible()
})

test('@db after an answer the focus goes to the next person who asks', async ({
  page,
  context,
}) => {
  const boss = await makePerson('admin')
  const asking = [await makePerson(null), await makePerson(null)]
  // Others who ask at the same time would stand in between.
  const names = [`Ann ${tag()}`, `Bea ${tag()}`]
  asking.forEach(({ id }, at) =>
    sql(`update public.staff_accounts set display_name = '${names[at]}',
      created_at = now() - interval '${20 - at} years' where user_id = '${id}'`),
  )
  await openSession(context, boss, true)
  await page.goto('/dashboard/people')
  await page.getByRole('button', { name: `Decline ${names[0]}` }).click()
  await confirm(page, boss.password, 'Decline')
  await expect(page.getByRole('button', { name: `Decline ${names[1]}` })).toBeFocused()
  await page.getByRole('button', { name: `Approve ${names[1]}` }).click()
  await confirm(page, boss.password, 'Approve')
  await expect(page.getByRole('button', { name: `Approve ${names[1]}` })).toHaveCount(0)
  // The next person of another test, or the title when nobody asks any more.
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.matches('li button, h2')))
    .toBe(true)
})

test('@db an admin finds no way to change the own row or a super admin', async ({
  page,
  context,
}) => {
  const [boss, other] = [await makePerson('admin'), await makePerson('super_admin')]
  await openSession(context, boss, true)
  for (const { email } of [boss, other]) {
    await openPageOf(page, email)
    await expect(row(page, email)).toBeVisible()
    await expect(row(page, email).getByRole('link')).toHaveCount(0)
  }
})

test('@db settings say who can help after a lost phone', async ({ browser }) => {
  for (const [role, words] of [
    ['writer', 'phone, an admin can'],
    ['admin', 'phone, a super admin can'],
    ['super_admin', 'phone, another super admin can'],
  ] as const) {
    const context = await browser.newContext()
    await openSession(context, await makePerson(role), true)
    const page = await context.newPage()
    await page.goto('/dashboard/settings')
    await expect(page.getByText(words)).toBeVisible()
    await context.close()
  }
})

test('@db change the name and the password, and the other device is logged out', async ({
  page,
  context,
  browser,
}) => {
  const person = await makePerson('writer')
  await openSession(context, person)
  const elsewhere = await browser.newContext()
  await openSession(elsewhere, person)
  const other = await elsewhere.newPage()
  await other.goto('/dashboard/settings')
  await expect(heading(other, 'Settings')).toBeVisible()

  await page.goto('/dashboard/settings')
  await page.getByLabel('Name', { exact: true }).fill('New Name')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('Name saved')).toBeVisible()
  await expect(page.getByRole('banner')).toContainText('New Name')

  await page.getByLabel('Current password').fill(person.password)
  await page.getByLabel('New password', { exact: true }).fill('a new long password')
  await page.getByLabel('New password again').fill('a new long passwort')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('This is not the same password.')).toBeVisible()
  await page.getByLabel('New password again').fill('a new long password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Password changed')).toBeVisible()
  await expect(page.getByLabel('Current password')).toHaveValue('')
  await page.reload()
  await expect(heading(page, 'Settings')).toBeVisible()

  await other.reload()
  await expect(other).toHaveURL('/login?next=%2Fdashboard%2Fsettings')
  await elsewhere.close()
})

test('@db log out everywhere ends the other device too, and going back shows nothing', async ({
  page,
  context,
}) => {
  const person = await makePerson('writer')
  await openSession(context, person)
  await page.goto('/dashboard')
  await page.goto('/dashboard/settings')
  await page.getByRole('button', { name: 'Log out everywhere' }).click()
  await expect(page).toHaveURL('/login')
  expect(sql(`select count(*) from auth.sessions where user_id = '${person.id}'`)).toBe('0')
  await page.goBack()
  await expect(page).toHaveURL('/login?next=%2Fdashboard%2Fsettings')
  await expect(page.getByText(person.email)).toHaveCount(0)
})

test('@db log out everywhere says so when it only worked here', async ({ page, context }) => {
  await openSession(context, await makePerson('writer'))
  await page.goto('/dashboard/settings')
  // Without a session the database cannot know whose devices to log out.
  await context.clearCookies()
  await page.getByRole('button', { name: 'Log out everywhere' }).click()
  await expect(page.getByText('maybe not on your other devices')).toBeVisible()
  await expect(heading(page, 'Log in')).toBeVisible()
})

const pages = [...adminPages, '/dashboard/settings']

for (const colorScheme of ['light', 'dark'] as const) {
  test(`@db people, activity and settings have no accessibility problems in the ${colorScheme} theme`, async ({
    page,
    context,
  }) => {
    await makePerson(null)
    await openSession(context, await makePerson('admin'), true)
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    for (const address of pages) {
      await page.goto(address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations, address).toEqual([])
    }
    await page.goto('/dashboard/people')
    await page.getByRole('button', { name: 'Approve' }).first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.waitForFunction(() => document.getAnimations().length === 0)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  })
}

test('@db people, activity and settings fit on a 320 px screen, also with text at 200%', async ({
  page,
  context,
}) => {
  await makePerson(null)
  await openSession(context, await makePerson('admin'), true)
  await page.setViewportSize({ width: 320, height: 640 })
  const tooWide = () =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  for (const address of pages) {
    await page.goto(address)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await tooWide(), address).toBeLessThanOrEqual(0)
    await page.addStyleTag({ content: 'html { font-size: 32px }' })
    expect(await tooWide(), `${address} with large text`).toBeLessThanOrEqual(0)
  }
  await page.goto('/dashboard/people')
  await page.addStyleTag({ content: 'html { font-size: 32px }' })
  await page.getByRole('button', { name: 'Approve' }).first().click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  expect(await dialog.evaluate((box) => box.scrollWidth - box.clientWidth)).toBeLessThanOrEqual(0)
})

test('@db an account is switched off with the keyboard alone', async ({ page, context }) => {
  const boss = await makePerson('admin')
  const person = await makePerson('writer')
  await openSession(context, boss, true)
  await openPageOf(page, person.email)
  await row(page, person.email)
    .getByRole('link', { name: /^Change / })
    .focus()
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Switch off account' }).focus()
  await page.keyboard.press('Enter')
  await page.getByRole('dialog').getByLabel('Your own password').focus()
  await page.keyboard.type(boss.password)
  await page.keyboard.press('Enter')
  await expect(page.getByRole('button', { name: 'Switch on account' })).toBeVisible()
})

test('@db after a reset the focus goes to the title, and a role that was not saved is gone', async ({
  page,
  context,
}) => {
  const boss = await makePerson('super_admin')
  const person = await makePerson('maintainer')
  sql(`insert into auth.mfa_factors (id, user_id, status, factor_type, created_at, updated_at)
    values (gen_random_uuid(), '${person.id}', 'verified', 'totp', now(), now())`)
  await openSession(context, boss, true)
  await page.goto(`/dashboard/people/${person.id}`)
  await page.getByRole('button', { name: 'Reset second step' }).click()
  await confirm(page, boss.password, 'Reset second step')
  await expect(page.getByRole('heading', { name: 'Account', exact: true })).toBeFocused()

  await choose(page, 'Lead writer')
  await page.getByRole('button', { name: 'Switch off account' }).click()
  await confirm(page, boss.password, 'Switch off')
  await page.getByRole('button', { name: 'Switch on account' }).click()
  await confirm(page, boss.password, 'Switch on')
  await expect(page.getByRole('radio', { name: /^Maintainer/ })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: 'Write guides' })).not.toBeChecked()
})
