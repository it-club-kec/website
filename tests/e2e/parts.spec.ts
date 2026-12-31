import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { awake, expect, test } from '../support/browser'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })

async function findProblems(page: Page) {
  await page.waitForFunction(() =>
    document.getAnimations().every((one) => one instanceof CSSAnimation || !one.pending),
  )
  await page.evaluate(() =>
    Promise.allSettled(
      document
        .getAnimations()
        .filter((one) => one instanceof CSSTransition)
        .map((one) => one.finished),
    ),
  )
  const { violations } = await new AxeBuilder({ page }).analyze()
  return violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(' ')}`)
}

for (const theme of ['light', 'dark'] as const) {
  test.describe(theme, () => {
    test.use({ colorScheme: theme, contextOptions: { reducedMotion: 'reduce' } })

    test('every part passes the accessibility scan', async ({ page }) => {
      await page.goto('/parts')
      expect(await findProblems(page)).toEqual([])
    })

    test('open parts and errors pass it too', async ({ page }) => {
      test.slow()
      await page.goto('/parts')
      await button(page, 'Send').click()
      await expect(page.getByLabel('Full name').last()).toBeFocused()
      await button(page, 'Show a message with Undo').click()
      await expect(page.getByText('Moved to trash')).toBeVisible()
      expect(await findProblems(page)).toEqual([])
      // Half faded out, it has too little contrast.
      await expect(page.getByText('Moved to trash')).toBeHidden({ timeout: 20_000 })

      await button(page, 'Event actions').click()
      await expect(page.getByRole('menu')).toBeVisible()
      expect(await findProblems(page)).toEqual([])
      await page.keyboard.press('Escape')

      for (const name of ['Open a question', 'Open a bottom sheet']) {
        await button(page, name).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        expect(await findProblems(page)).toEqual([])
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).toBeHidden()
      }
    })
  })
}

test('nothing scrolls sideways on the smallest phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  await page.goto('/parts')
  const extra = await page.evaluate(() => {
    const { scrollWidth, clientWidth } = document.documentElement
    return scrollWidth - clientWidth
  })
  expect(extra).toBeLessThanOrEqual(0)
})

test('a dialog keeps focus inside, closes with Esc and gives focus back', async ({
  page,
  browserName,
  isMobile,
}) => {
  await page.goto('/parts')
  const opener = button(page, 'Open a question')
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Cancel your registration?' })
  await expect(dialog).toBeVisible()

  for (let presses = 0; presses < 6; presses++) {
    await page.keyboard.press('Tab')
    const outside = await page.evaluate(
      () => document.activeElement !== document.body && !document.activeElement?.closest('dialog'),
    )
    expect(outside).toBe(false)
  }

  const before = await page.evaluate(() => scrollY)
  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).toBe(
    'hidden',
  )
  const hasWheel = !(browserName === 'webkit' && isMobile)
  if (hasWheel) {
    await page.mouse.move(5, 5)
    await page.mouse.wheel(0, 400)
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
  expect(await page.evaluate(() => scrollY)).toBe(before)
})

test('a press outside closes a dialog only when nothing typed is lost', async ({ page }) => {
  await page.goto('/parts')
  const dialog = page.getByRole('dialog', { name: 'Rename the event' })
  const opener = button(page, 'Open a dialog with a field')

  await awake(opener)
  await opener.click()
  await expect(dialog).toBeVisible()
  await page.mouse.click(5, 5)
  await expect(dialog).toBeHidden()

  await opener.click()
  await dialog.getByLabel('Title').fill('A new name')
  await page.mouse.click(5, 5)
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Title')).toHaveValue('A new name')
  await dialog.getByRole('button', { name: 'Close' }).click()
  await expect(dialog).toBeHidden()
})

test('two dialogs that close in one press leave the page as it was', async ({ page }) => {
  await page.goto('/parts')
  const opener = button(page, 'Open a dialog with a field')
  await opener.focus()
  await page.keyboard.press('Enter')
  await button(page, 'Delete instead').press('Enter')
  await expect(page.getByRole('dialog', { name: 'Delete this event?' })).toBeVisible()
  await button(page, 'Delete it').press('Enter')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  expect(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY)).not.toBe(
    'hidden',
  )
  await expect(opener).toBeFocused()
})

test('one dialog for every row starts empty and keeps its words while it closes', async ({
  page,
}) => {
  await page.goto('/parts')
  const first = page.getByRole('dialog', { name: 'Points for Null Pointers' })
  await button(page, 'Add points to Null Pointers').click()
  await first.getByLabel('Points').fill('50')
  await first.getByLabel('Reason').fill('Typed for the first team')
  await button(page, 'Cancel').click()
  const kept = page.locator('dialog', { hasText: 'Points for' })
  await expect(kept).toContainText('Points for Null Pointers')
  await expect(page.getByRole('dialog')).toHaveCount(0)

  await button(page, 'Add points to Root Access').click()
  const second = page.getByRole('dialog', { name: 'Points for Root Access' })
  await expect(second.getByLabel('Points')).toHaveValue('')
  await expect(second.getByLabel('Reason')).toHaveValue('')

  await second.getByLabel('Points').fill('20')
  await second.getByLabel('Reason').fill('closed')
  await button(page, 'Add points').click()
  await expect(second.getByRole('alert')).toContainText('Scoring is closed for this event.')
  await second.getByLabel('Reason').fill('Best idea')
  await button(page, 'Add points').click()
  await expect(page.getByText('20 points for Root Access')).toBeVisible()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test('a wrong field in a closed tab opens its tab', async ({ page }) => {
  await page.goto('/parts')
  await button(page, 'Save event').click()
  await expect(page.getByRole('tab', { name: 'Time' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel('Event date')).toBeFocused()
  await expect(page.getByRole('alert').filter({ hasText: 'Room: Fill this in.' })).toBeVisible()
})

test('selecting text from inside a dialog to the outside does not close it', async ({ page }) => {
  await page.goto('/parts')
  await button(page, 'Open a dialog with a field').click()
  const dialog = page.getByRole('dialog')
  const field = await dialog.getByLabel('Title').boundingBox()
  if (!field) throw new Error('The field has no place on the page')
  await page.mouse.move(field.x + 60, field.y + 20)
  await page.mouse.down()
  await page.mouse.move(5, 5)
  await page.mouse.up()
  await expect(dialog).toBeVisible()
})

test('a menu works with the keyboard alone', async ({ page }) => {
  await page.goto('/parts')
  const opener = button(page, 'Event actions')
  const item = (name: string) => page.getByRole('menuitem', { name })
  await opener.focus()

  await page.keyboard.press('ArrowDown')
  await expect(opener).toHaveAttribute('aria-expanded', 'true')
  await expect(item('Edit event')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(item('Copy link')).toBeFocused()
  await page.keyboard.press('End')
  await expect(item('Delete event')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(item('Edit event')).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await expect(item('Delete event')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('menu')).toBeHidden()
  await expect(opener).toBeFocused()

  await page.keyboard.press('ArrowUp')
  await expect(item('Delete event')).toBeFocused()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Cancel your registration?' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(opener).toBeFocused()
})

test('a second press on the menu button closes the menu', async ({ page }) => {
  await page.goto('/parts')
  const opener = button(page, 'Event actions')
  await opener.click()
  await expect(page.getByRole('menu')).toBeVisible()
  await opener.click()
  await expect(page.getByRole('menu')).toBeHidden()
})

test('a menu stays on a small screen with very large text', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 420 })
  await page.goto('/parts')
  await page.addStyleTag({ content: 'html { font-size: 200% !important }' })
  for (const name of ['Event actions', 'More']) {
    for (const block of ['start', 'center', 'end'] as const) {
      const opener = button(page, name)
      await opener.evaluate((element, place) => element.scrollIntoView({ block: place }), block)
      await opener.press('ArrowUp')
      const menu = page.getByRole('menu')
      await expect(menu).toBeVisible()
      const last = menu.getByRole('menuitem').last()
      await expect(last).toBeFocused()
      await expect(last).toBeInViewport({ ratio: 0.9 })
      const box = await menu.evaluate((list: HTMLElement) => {
        const { left, right, top, bottom } = list.getBoundingClientRect()
        return left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight
      })
      expect(box, `${name}, ${block}`).toBe(true)
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
    }
  }
})

test('a refused form keeps what was typed and goes to the wrong field', async ({ page }) => {
  await page.goto('/parts')
  const form = page.locator('form', { hasText: 'College email' })
  await form.getByLabel('Full name').fill('Asha Example')
  await form.getByLabel('College email').fill('taken@college.test')
  await form.getByLabel('Semester').selectOption('second')
  await form.getByLabel('What do you want to work on?').fill('Short')
  await form.getByText('Design').click()
  await form.getByText('I am a beginner').click()
  await form.getByRole('button', { name: 'Send' }).click()

  await expect(form.getByText('Write at least 10 characters.')).toBeVisible()
  await form.getByLabel('What do you want to work on?').fill('A website for my school')
  await form.getByRole('button', { name: 'Send' }).click()

  const email = form.getByLabel('College email')
  await expect(email).toBeFocused()
  await expect(email).toHaveAccessibleDescription(/already on the list/)
  await expect(form.getByLabel('Full name')).toHaveValue('Asha Example')
  await expect(form.getByLabel('Semester')).toHaveValue('second')
  await expect(form.getByLabel('Design')).toBeChecked()

  await email.fill('asha@college.test')
  await expect(email).toHaveAccessibleDescription('')
  await form.getByRole('button', { name: 'Send' }).click()
  await expect(page.getByText('Welcome, Asha Example')).toBeVisible()
})

test('a file can be chosen, and one that is too large is refused', async ({ page }) => {
  await page.goto('/parts')
  const upload = page.getByLabel('Drop a file or choose one')
  const file = (name: string, mimeType: string, bytes: number) => ({
    name,
    mimeType,
    buffer: Buffer.alloc(bytes),
  })
  await upload.setInputFiles(file('team-poster.pdf', 'application/pdf', 2_400_000))
  await expect(upload).toHaveAccessibleDescription('team-poster.pdf 2.4 MB')
  await upload.setInputFiles(file('team-poster.pdf', 'application/pdf', 10_000_001))
  await expect(upload).toHaveAccessibleDescription(/too large Choose a file under 10 MB/)
  await upload.setInputFiles(file('notes.txt', 'text/plain', 20))
  await expect(upload).toHaveAccessibleDescription(/cannot use this kind/)

  const heard = await upload.evaluate((input: HTMLInputElement) => {
    const types: string[] = []
    for (const type of ['input', 'change']) {
      document.addEventListener(type, () => types.push(type), { once: true })
    }
    const dataTransfer = new DataTransfer()
    dataTransfer.items.add(new File(['x'], 'dropped.png', { type: 'image/png' }))
    input.parentElement?.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }))
    return types
  })
  expect(heard).toEqual(['input', 'change'])
  await expect(upload).toHaveAccessibleDescription(/dropped.png/)
})
