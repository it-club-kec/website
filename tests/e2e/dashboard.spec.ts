import AxeBuilder from '@axe-core/playwright'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { openSession } from '../support/sessions'

test.afterAll(removePeople)

const roles = {
  super_admin: { title: /^Good (morning|afternoon|evening)$/, links: 15 },
  admin: { title: /^Good (morning|afternoon|evening)$/, links: 15 },
  maintainer: { title: 'Hello, maintainer', links: 6 },
  lead_writer: { title: 'Hello, writer', links: 6 },
  writer: { title: 'Hello, writer', links: 5 },
}

for (const [role, { title, links }] of Object.entries(roles)) {
  test(`@db the ${role} sees the overview and the menu of that role, in both themes`, async ({
    page,
    context,
  }) => {
    await openSession(
      context,
      await makePerson(role as keyof typeof roles),
      !role.endsWith('writer'),
    )
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.goto('/dashboard')
      await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()
      const menu = page.getByRole('navigation', { name: 'Dashboard' })
      await expect(menu.getByRole('link')).toHaveCount(links)
      await expect(menu.getByRole('link', { name: 'Overview' })).toHaveAttribute(
        'aria-current',
        'page',
      )
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations).toEqual([])
    }
  })
}

test('@db the menu of names opens and closes on a phone, with the keyboard too', async ({
  page,
  context,
}) => {
  await openSession(context, await makePerson('writer'))
  await page.setViewportSize({ width: 390, height: 700 })
  await page.goto('/dashboard')
  const open = page.getByRole('button', { name: 'Open menu' })
  const menu = page.getByRole('dialog', { name: 'Menu' })
  await open.focus()
  await page.keyboard.press('Enter')
  await expect(menu.getByRole('button', { name: 'Close menu' })).toBeFocused()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.keyboard.press('Escape')
  await expect(menu).toBeHidden()
  await expect(open).toBeFocused()

  await open.click()
  await page.mouse.click(370, 300)
  await expect(menu).toBeHidden()
  await open.click()
  await menu.getByRole('link', { name: 'Overview' }).click()
  await expect(menu).toBeHidden()
})

test('@db a wrong address keeps the menu, and its scripts run', async ({ page, context }) => {
  await openSession(context, await makePerson('writer'))
  await page.goto('/dashboard/no/such-page')
  await expect(page.getByRole('heading', { level: 1, name: 'Wrong turn' })).toBeVisible()
  await expect(page.locator('meta[name=robots]').first()).toHaveAttribute('content', /noindex/)
  const theme = page.locator('html')
  const before = await theme.getAttribute('data-theme')
  await page
    .getByRole('button', { name: /Use (dark|light) theme/ })
    .first()
    .click()
  await expect(theme).not.toHaveAttribute('data-theme', before!)
  await page.getByRole('link', { name: 'Go to overview' }).click()
  await expect(page).toHaveURL('/dashboard')
})

test('@db the overview fits on a 320 px screen, also with text at 200%', async ({
  page,
  context,
}) => {
  await openSession(context, await makePerson('admin'), true)
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/dashboard')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  const tooWide = () =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(await tooWide()).toBeLessThanOrEqual(0)
  await page.addStyleTag({ content: 'html { font-size: 32px }' })
  expect(await tooWide()).toBeLessThanOrEqual(0)
})

test('@db the menu folds to icons, stays folded after a reload, and does not jump', async ({
  page,
  context,
}) => {
  await openSession(context, await makePerson('writer'))
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/dashboard')
  const fold = page.getByRole('button', { name: 'Full menu' })
  const width = async () => (await page.getByRole('banner').boundingBox())!.width
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  expect(await width()).toBe(264)

  await fold.focus()
  await page.keyboard.press('Enter')
  await expect(fold).toHaveAttribute('aria-expanded', 'false')
  await expect(fold).toBeFocused()
  expect(await width()).toBe(72)
  await expect(page.getByRole('link', { name: 'Overview' })).toBeVisible()

  // Folded in the HTML itself, so before any script runs.
  expect(await (await page.request.get('/dashboard')).text()).not.toContain('data-wide=""')
  await page.reload()
  expect(await width()).toBe(72)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }

  await page.keyboard.press('Tab')
  await fold.click()
  await expect(fold).toHaveAttribute('aria-expanded', 'true')
  expect(await width()).toBe(264)
  await page.reload()
  expect(await width()).toBe(264)
})

for (const look of ['full', 'folded', 'phone'] as const) {
  test(`@db the account menu works with keys and mouse, ${look}`, async ({ page, context }) => {
    const person = await makePerson('writer')
    await openSession(context, person)
    await page.setViewportSize(
      look === 'phone' ? { width: 390, height: 700 } : { width: 1280, height: 700 },
    )
    await page.goto('/dashboard')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (look === 'folded') await page.getByRole('button', { name: 'Full menu' }).click()
    if (look === 'phone') await page.getByRole('button', { name: 'Open menu' }).click()

    const place = page.getByRole(look === 'phone' ? 'dialog' : 'banner')
    const button = place.getByRole('button', { name: /Account menu/ })
    const menu = page.getByRole('menu', { name: 'Account menu' })
    await button.focus()
    await page.keyboard.press('Enter')
    await expect(menu.getByRole('menuitem')).toHaveText([
      'My profile',
      'Password and security',
      'Show me around',
      'View the site',
      'Log out',
    ])
    await expect(menu).toContainText(person.email)
    const [list, face] = [(await menu.boundingBox())!, (await button.boundingBox())!]
    if (look === 'folded') expect(list.x).toBeGreaterThanOrEqual(face.x + face.width)
    else expect(list.y + list.height).toBeLessThanOrEqual(face.y)
    // While the menu appears its words are paler.
    await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)))
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

    await expect(menu.getByRole('menuitem', { name: 'My profile' })).toBeFocused()
    await page.keyboard.press('ArrowUp')
    await expect(menu.getByRole('menuitem', { name: 'Log out' })).toBeFocused()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()
    await expect(button).toBeFocused()

    await button.click()
    await page.mouse.click(700, 20)
    await expect(menu).toBeHidden()
  })
}

test('@db "Log out" in the account menu ends the session', async ({ page, context }) => {
  await openSession(context, await makePerson('writer'))
  await page.setViewportSize({ width: 1280, height: 700 })
  await page.goto('/dashboard')
  await page.getByRole('button', { name: /Account menu/ }).click()
  await page.getByRole('menuitem', { name: 'Log out' }).click()
  await expect(page).toHaveURL('/login')
  await page.goto('/dashboard')
  await expect(page).toHaveURL(/\/login/)
})

test('@db in a short window the links scroll and the account stays', async ({ page, context }) => {
  await openSession(context, await makePerson('admin'), true)
  for (const width of [1280, 800]) {
    await page.setViewportSize({ width, height: 420 })
    await page.goto('/dashboard')
    const account = page.getByRole('button', { name: /Account menu/ })
    const theme = page.getByRole('banner').getByRole('button', { name: /Use (dark|light) theme/ })
    await expect(account).toBeInViewport({ ratio: 1 })
    await expect(theme).toBeInViewport({ ratio: 1 })
    await page.getByRole('link', { name: 'Settings' }).focus()
    await expect(page.getByRole('link', { name: 'Settings' })).toBeInViewport({ ratio: 0.95 })
    await expect(account).toBeInViewport({ ratio: 1 })
    expect(await page.evaluate(() => window.scrollY)).toBe(0)
  }
})
