import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { removeGroups } from '../support/certificates'
import { address, makeEvent, makePlace, mine, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'

test.afterAll(() => {
  removeGroups()
  removeMine()
  removePeople()
})

const box = (page: Page) => page.getByRole('dialog')
const step = (page: Page, name: string) => page.getByRole('dialog', { name })
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()

/** Everything in the box can be read, and it does not lie over what it explains. */
async function isClear(page: Page) {
  const problems = () =>
    page.evaluate(() => {
      const dialog = document.querySelector('dialog:modal')!
      const [frame, words] = [...dialog.children].map((one) => one.getBoundingClientRect())
      const apart =
        words!.left >= frame!.right ||
        words!.right <= frame!.left ||
        words!.top >= frame!.bottom ||
        words!.bottom <= frame!.top
      const [text, buttons] = [...dialog.children[1]!.children]
      const start = text!.querySelector('[id$=-text]')!.getBoundingClientRect()
      const line = parseFloat(getComputedStyle(text!).lineHeight) || 20
      return [
        start.top + line > buttons!.getBoundingClientRect().top && 'hides the text',
        !apart && 'covers what it explains',
        frame!.height < 40 && 'shows nothing',
        (words!.left < 0 || words!.right > innerWidth) && 'too wide',
        (words!.top < 0 || words!.bottom > innerHeight) && 'too high',
        document.documentElement.scrollWidth > innerWidth && 'moves the page sideways',
      ].filter(Boolean)
    })
  // After a turn the box needs a moment to move.
  await expect.poll(problems).toEqual([])
}

async function goThrough(page: Page) {
  await expect(box(page)).toBeVisible()
  for (;;) {
    await isClear(page)
    const text = await page.getByText(/^\d of \d$/).textContent()
    const [now, all] = text!.split(' of ')
    if (now === all) break
    await press(page, 'Next')
    await expect(page.getByText(`${Number(now) + 1} of ${all}`)).toBeVisible()
  }
  await press(page, 'Done')
  await expect(box(page)).toHaveCount(0)
}

test('@db the offer waits, goes through the menu, and does not come back', async ({
  page,
  context,
}) => {
  await openSession(context, await makePerson('admin'), true)
  const loaded: string[] = []
  page.on('request', (request) => loaded.push(request.url()))
  const answer = await page.goto('/dashboard')
  const policy = answer!.headers()['content-security-policy']!
  expect(/script-src[^;]*/.exec(policy)![0]).not.toContain('unsafe-inline')
  await expect(page.getByText('New here?')).toBeVisible()
  await expect(box(page)).toHaveCount(0)

  const before = loaded.length
  await press(page, 'Show me around')
  await expect(step(page, 'This is your menu')).toBeVisible()
  expect(loaded.slice(before).some((url) => url.includes('.js'))).toBe(true)
  await expect(page.getByText('1 of 8')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Next' })).toBeFocused()
  await goThrough(page)
  await expect(page.locator('#content')).toBeFocused()

  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('New here?')).toHaveCount(0)

  await context.clearCookies()
  await openSession(context, await makePerson('admin'), true)
  await page.goto('/dashboard')
  await expect(page.getByText('New here?')).toBeVisible()
})

test('@db the tour starts again from the account menu, by keyboard, in both themes', async ({
  page,
  context,
  isMobile,
}) => {
  await openSession(context, await makePerson('writer'))
  await page.goto('/dashboard')
  await press(page, 'Not now')
  if (isMobile) await press(page, 'Open menu')
  await page
    .getByRole(isMobile ? 'dialog' : 'banner')
    .getByRole('button', { name: /Account menu/ })
    .click()
  await page.getByRole('menuitem', { name: 'Show me around' }).click()
  await expect(step(page, 'This is your menu')).toBeVisible()
  await page.keyboard.press('ArrowRight')
  await expect(step(page, 'Writing')).toBeVisible()
  await isClear(page)
  await page.evaluate(() => Promise.all(document.getAnimations().map(({ finished }) => finished)))
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
  for (let presses = 0; presses < 5; presses++) {
    await page.keyboard.press('Tab')
    expect(
      await page.evaluate(() => !document.activeElement!.closest('main, header')),
      'the page behind cannot be reached',
    ).toBe(true)
  }
  await page.keyboard.press('ArrowLeft')
  await expect(step(page, 'This is your menu')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(box(page)).toHaveCount(0)
  await expect(
    page.getByRole('button', { name: isMobile ? 'Open menu' : /Account menu/ }).first(),
  ).toBeFocused()
})

test('@db the back button ends a tour and leaves the page usable', async ({ page, context }) => {
  await openSession(context, await makePerson('maintainer'), true)
  await page.goto('/dashboard')
  await page
    .getByRole('navigation', { name: 'Dashboard' })
    .getByRole('link', { name: 'Events' })
    .click()
  await page.getByRole('link', { name: 'New event' }).first().click()
  await press(page, 'How this page works')
  await expect(step(page, 'What, when and where')).toBeVisible()
  await isClear(page)
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible()
  await expect(box(page)).toHaveCount(0)
  await page.getByRole('link', { name: 'New event' }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: 'New event' })).toBeVisible()
  await expect(box(page)).toHaveCount(0)
  await page.getByRole('textbox', { name: 'Title', exact: true }).fill('Made up')
})

test('@db the tour fits on a 320 px screen, also with text at 200%', async ({ page, context }) => {
  await openSession(context, await makePerson('admin'), true)
  await page.setViewportSize({ width: 320, height: 640 })
  for (const size of ['16px', '32px']) {
    await page.goto('/dashboard')
    await page.evaluate(() => localStorage.clear())
    await page.reload()
    await page.addStyleTag({ content: `html { font-size: ${size} }` })
    await press(page, 'Show me around')
    await goThrough(page)
    await page.goto('/dashboard/guides/new')
    await page.addStyleTag({ content: `html { font-size: ${size} }` })
    await press(page, 'How this page works')
    await goThrough(page)
  }
})

/** Nothing has to be scrolled to read the whole box. */
const showsAll = (page: Page) =>
  expect
    .poll(() =>
      page.evaluate(() => {
        const words = document.querySelector('dialog:modal')!.children[1]!
        return words.scrollHeight - words.clientHeight
      }),
    )
    .toBe(0)

test('@db a phone held sideways shows all words, and a turned one stays on its step', async ({
  page,
  context,
}) => {
  await openSession(context, await makePerson('admin'), true)
  await page.setViewportSize({ width: 640, height: 360 })
  await page.goto('/dashboard/guides/new')
  await press(page, 'How this page works')
  await press(page, 'Next')
  await expect(step(page, 'Just write')).toBeVisible()
  await showsAll(page)
  await isClear(page)
  await press(page, 'Back')
  await goThrough(page)

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/dashboard')
  await press(page, 'Show me around')
  for (const [width, height] of [
    [800, 1280],
    [360, 640],
    [640, 360],
    [1280, 800],
  ] as const) {
    await page.setViewportSize({ width, height })
    await expect(page.getByText('1 of 8')).toBeVisible()
    await isClear(page)
  }
})

test('@db the last step at the door is whole on a small phone', async ({ page, context }) => {
  await openSession(context, await makePerson('admin'), true)
  await page.setViewportSize({ width: 360, height: 640 })
  const { id } = makeEvent()
  makePlace(id)
  await page.goto(`/dashboard/events/${id}/check-in`)
  await press(page, 'How this page works')
  await expect(box(page)).toBeVisible()
  while (await page.getByRole('button', { name: 'Next', exact: true }).isVisible()) {
    await press(page, 'Next')
  }
  await expect(step(page, 'No code? No problem')).toBeVisible()
  await showsAll(page)
  await isClear(page)
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'How this page works' })).toBeFocused()
  await expect(page.getByRole('button', { name: 'How this page works' })).toBeInViewport()
})

test('@db a helper without the last word sees who approves certificates', async ({
  page,
  context,
}) => {
  const helper = await makePerson('maintainer')
  sql(`update public.staff_accounts set rights = '{certificates}' where user_id = '${helper.id}'`)
  await openSession(context, helper, true)
  const group = Number(
    sql(`insert into public.certificate_batches (kind, event_title, event_date, template, id_prefix, sentence, subject, message)
      values ('other', 'Tour ${mine}', '2026-12-20', 'workshop', 'WS26', 'for helping.', 'Your certificate', 'Well done, {person_name}.') returning id`),
  )
  sql(`insert into public.certificates (batch_id, person_name, email)
    values (${group}, 'Asha Example', '${address()}')`)
  await page.goto(`/dashboard/certificates/${group}/check`)
  await press(page, 'How this page works')
  await expect(step(page, 'The email')).toBeVisible()
  while (await page.getByRole('button', { name: 'Next', exact: true }).isVisible()) {
    await press(page, 'Next')
  }
  await expect(step(page, 'An admin approves')).toBeVisible()
  const isFramed = await page.evaluate(() => {
    const frame = document.querySelector('dialog:modal')!.children[0]!.getBoundingClientRect()
    const words = [...document.querySelectorAll('main p, main h2, main h3')].find(
      ({ textContent }) => textContent === 'An admin approves this group',
    )!
    const { top, bottom } = words.getBoundingClientRect()
    return top >= frame.top && bottom <= frame.bottom
  })
  expect(isFramed).toBe(true)
  await isClear(page)
})

test('@db nothing of the tour loads before somebody starts it', async ({ page, context }) => {
  await openSession(context, await makePerson('writer'))
  const files: { url: string; text: Promise<string> }[] = []
  page.on('response', (response) => {
    if (/\.(js|css)(\?|$)/.test(response.url())) {
      files.push({ url: response.url(), text: response.text() })
    }
  })
  const engine = async () => {
    const texts = await Promise.all(files.map(({ text }) => text))
    return texts.some((text) => text.includes('skipMissingElement'))
  }
  await page.goto('/dashboard/guides', { waitUntil: 'networkidle' })
  expect(await engine()).toBe(false)
  await press(page, 'How this page works')
  await expect(box(page)).toBeVisible()
  expect(await engine()).toBe(true)
})
