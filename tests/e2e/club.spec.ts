import AxeBuilder from '@axe-core/playwright'
import { awake, expect, test } from '../support/browser'

const clubPages = [
  '/',
  '/team',
  '/team/25-26',
  '/about',
  '/privacy',
  '/contact',
  '/join',
  '/join/leave',
]
const sizes = { computer: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }

for (const path of clubPages) {
  test.describe(path, () => {
    for (const colorScheme of ['light', 'dark'] as const) {
      for (const [name, viewport] of Object.entries(sizes)) {
        test.describe(`${colorScheme}, ${name}`, () => {
          test.use({ viewport, colorScheme, contextOptions: { reducedMotion: 'reduce' } })

          test('has one headline and passes the accessibility scan', async ({ page }) => {
            await page.goto(path)
            await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
            const { violations } = await new AxeBuilder({ page }).analyze()
            const found = violations.map(({ id, nodes }) => [id, ...nodes.map((node) => node.html)])
            expect(found).toEqual([])
          })
        })
      }
    }

    for (const width of [390, 320]) {
      test(`nothing is wider than a ${width} px screen, also with large text`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 })
        await page.goto(path)
        const tooWide = () =>
          page.evaluate(() => {
            const { scrollWidth, clientWidth } = document.documentElement
            return scrollWidth - clientWidth
          })
        expect(await tooWide()).toBeLessThanOrEqual(0)
        await page.addStyleTag({ content: 'html { font-size: 32px }' })
        expect(await tooWide()).toBeLessThanOrEqual(0)
      })
    }
  })
}

test.describe('home', () => {
  for (const [name, viewport] of Object.entries(sizes)) {
    test(`the headline is the first and largest thing on a ${name}`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.goto('/', { waitUntil: 'networkidle' })
      const largest = await page.evaluate(
        () =>
          new Promise<(string | undefined)[]>((done) =>
            new PerformanceObserver((list) =>
              done(
                list
                  .getEntries()
                  .map((entry) => (entry as unknown as { element?: Element }).element?.tagName),
              ),
            ).observe({ type: 'largest-contentful-paint', buffered: true }),
          ),
      )
      // A slow computer paints the header first. The last entry is the largest thing.
      expect(largest.at(-1)).toBe('H1')
    })
  }

  test('says so when the last event is over, without waiting for a new page', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2090-01-01T00:00:00Z'))
    await page.goto('/')
    const main = page.getByRole('main')
    await expect(main.getByRole('heading', { name: 'No events right now' })).toBeVisible()
    await expect(main.getByRole('link', { name: 'Join Discord' })).toBeVisible()
    await expect(main.getByRole('article').getByRole('link', { name: 'Practice CTF' })).toHaveCount(
      0,
    )
  })

  test('opens a notice of the club once', async ({ browser }) => {
    const page = await (await browser.newContext()).newPage()
    // Only one notice opens, the newest. A test of the dashboard may have a newer one right now.
    await page.addInitScript(() => {
      const read = Storage.prototype.getItem
      Storage.prototype.getItem = function (key) {
        return /^notice-(?!1$)/.test(key) ? 'seen' : read.call(this, key)
      }
    })
    await page.goto('/')
    const notice = page.getByRole('dialog', { name: 'Hackathon sign-up is open' })
    await expect(notice.getByRole('link', { name: 'See the event' })).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(notice).toBeHidden()
    await page.reload()
    await page.waitForTimeout(300)
    await expect(notice).toBeHidden()
  })

  for (const width of [390, 320]) {
    test(`a long message in the strip is not squeezed beside its link at ${width} px`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 844 })
      await page.goto('/')
      const link = page.getByRole('main').getByRole('link', { name: 'Save a seat' })
      const words = page.getByText('Sign-up for Build your first website is open.')
      const [below, above] = await Promise.all([link.boundingBox(), words.boundingBox()])
      expect(above!.width).toBeGreaterThan(190)
      expect(below!.y).toBeGreaterThanOrEqual(above!.y + above!.height)
    })
  }

  test('without JavaScript the team has its heading and link, and no hole', async ({ browser }) => {
    const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
    await page.goto('/')
    const team = page.locator('section', { hasText: 'Who runs the club' }).first()
    await expect(team.getByRole('link', { name: 'Meet the team' })).toBeVisible()
    expect((await team.boundingBox())!.height).toBeLessThan(400)
  })

  test('the scroll cue leads to the events by keyboard', async ({ page }) => {
    await page.goto('/')
    const cue = page.getByRole('link', { name: 'Scroll to explore' })
    await awake(cue)
    await cue.press('Enter')
    await expect(page.getByRole('heading', { name: 'Coming up' })).toBeInViewport()
    await expect(page.locator('#coming-up')).toBeFocused()
  })
})

test.describe('team', () => {
  test('the years are links, and the chosen one is marked', async ({ page }) => {
    await page.goto('/team')
    const years = page.getByRole('navigation', { name: 'Years' })
    await expect(years.locator('[aria-current=page]')).toHaveText('८३/८४')
    await years.getByRole('link', { name: '८२/८३' }).press('Enter')
    await expect(page).toHaveURL('/team/25-26')
    await expect(page.getByText('The team of ८२/८३, 2025/26.')).toBeVisible()
    await expect(years.locator('[aria-current=page]')).toHaveText('८२/८३')
    await years.getByRole('link', { name: '८३/८४' }).click()
    await expect(page).toHaveURL('/team')
  })

  test('the newest year has one address for search engines', async ({ page }) => {
    await page.goto('/team/26-27')
    await expect(page.locator('link[rel=canonical]')).toHaveAttribute('href', /\/team$/)
  })

  test('a year that is not published says 404 and gives nothing away', async ({ request }) => {
    for (const year of ['27-28', 'no-such-thing']) {
      const answer = await request.get(`/team/${year}`)
      expect(answer.status(), year).toBe(404)
      expect(await answer.text(), year).not.toContain('Leading the club')
    }
  })
})

test('the privacy page says what we keep, how long, and where to ask', async ({ page }) => {
  await page.goto('/privacy')
  const main = page.getByRole('main')
  for (const name of ['What we ask for', 'How long we keep it', 'What you can ask for']) {
    await expect(main.getByRole('heading', { name })).toBeVisible()
  }
  await expect(main.getByRole('link', { name: 'contact page' }).first()).toHaveAttribute(
    'href',
    '/contact',
  )
})
