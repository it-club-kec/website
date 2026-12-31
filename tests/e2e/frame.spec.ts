import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { awake, expect, test } from '../support/browser'

/** For tests that cause console errors on purpose. */
const testWithErrors = test.extend({ consoleGuard: async ({}, provide) => provide() })

/** Safari only stops at links and buttons with Option held, unless the person changes a setting. */
const pressTab = (page: Page) =>
  page.keyboard.press(
    page.context().browser()?.browserType().name() === 'webkit' ? 'Alt+Tab' : 'Tab',
  )

const phone = { width: 390, height: 844 }
const theme = (page: Page) => page.locator('html')
const openMenu = (page: Page) => page.getByRole('button', { name: 'Open menu' })
const menu = (page: Page) => page.getByRole('dialog', { name: 'Menu' })
const notice = (page: Page) => page.getByRole('dialog', { name: 'Dristi sign-up is open' })

const isBlocked = (page: Page) =>
  page.evaluate(() => document.querySelector('dialog:modal') !== null)
const homeLink = (page: Page) => page.getByRole('link', { name: 'KEC IT Club, home page' })
const allowNotice = (page: Page) => page.evaluate(() => localStorage.removeItem('notice-0'))

async function openParts(page: Page) {
  await page.goto('/parts/frame')
  await expect(notice(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(notice(page)).toBeHidden()
}

test('the skip link is the first stop and leads to the content', async ({ page }) => {
  await page.goto('/')
  const skip = page.getByRole('link', { name: 'Skip to content' })
  await awake(skip)
  await pressTab(page)
  await expect(skip).toBeFocused()
  await expect(skip).toBeInViewport()
  await page.keyboard.press('Enter')
  await expect(page.locator('main#content')).toBeFocused()
})

test('header and footer are complete without any script', async ({ browser }) => {
  const page = await (
    await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } })
  ).newPage()
  await page.goto('/')
  const main = page.getByRole('navigation', { name: 'Main' })
  await expect(main.getByRole('link')).toHaveText([
    'About',
    'Events',
    'Dristi',
    'Guides',
    'Blog',
    'Team',
  ])
  await expect(page.getByRole('banner').getByRole('link', { name: 'Join the club' })).toBeVisible()
  await expect(
    page.getByRole('contentinfo').getByRole('link', { name: 'Certificates' }),
  ).toBeVisible()
})

test('the current page is marked, and so is the part of the site around it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  const main = page.getByRole('navigation', { name: 'Main' })
  await expect(main.locator('[aria-current]')).toHaveCount(0)

  await page.evaluate(() => history.pushState(null, '', '/events'))
  await expect(main.getByRole('link', { name: 'Events' })).toHaveAttribute('aria-current', 'page')

  await page.evaluate(() => history.pushState(null, '', '/guides/your-first-ctf'))
  await expect(main.getByRole('link', { name: 'Guides' })).toHaveAttribute('aria-current', 'true')
  await expect(main.locator('[aria-current]')).toHaveCount(1)
})

test('the Top button comes after a while and leads back up', async ({ page }) => {
  await page.goto('/about')
  const top = page.getByRole('button', { name: 'Top of the page' })
  await expect(page.getByRole('contentinfo')).toBeAttached()
  await expect(top).toBeHidden()
  await awake(page.locator('main#content'))
  // Safari on GitHub sometimes loses the focus on the way up.
  await expect(async () => {
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
    await expect(top).toBeInViewport({ ratio: 1 })
    await top.click()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    await expect(top).toBeHidden()
    await expect(page.locator('main#content')).toBeFocused()
  }).toPass()
})

test.describe('menu', () => {
  test.use({ viewport: phone })

  test('works by keyboard and gives the focus back', async ({ page }) => {
    await page.goto('/')
    await openMenu(page).focus()
    await page.keyboard.press('Enter')
    await expect(menu(page)).toBeVisible()
    await expect(menu(page).getByRole('button', { name: 'Close menu' })).toBeFocused()

    await pressTab(page)
    await expect(menu(page).getByRole('link', { name: 'About' })).toBeFocused()

    await page.keyboard.press('Escape')
    await expect(menu(page)).toBeHidden()
    await expect(openMenu(page)).toBeFocused()

    await page.keyboard.press('Enter')
    await expect(menu(page)).toBeVisible()
    await page.keyboard.press('Enter')
    await expect(menu(page)).toBeHidden()
    await expect(openMenu(page)).toBeFocused()
  })

  test('the page behind a notice or the menu stays where it is', async ({
    page,
    browserName,
    isMobile,
  }) => {
    test.skip(browserName === 'webkit' && isMobile, 'this test browser has no wheel')
    const tryToScroll = async () => {
      await page.mouse.move(200, 30)
      await page.mouse.wheel(0, 600)
      await page.keyboard.press('End')
      await page.waitForTimeout(300)
      return page.evaluate(() => scrollY)
    }
    await page.goto('/parts/frame')
    await expect(notice(page)).toBeVisible()
    expect(await tryToScroll(), 'notice').toBe(0)
    await page.keyboard.press('Escape')
    await openMenu(page).click()
    await expect(menu(page)).toBeVisible()
    expect(await tryToScroll(), 'menu').toBe(0)
  })

  test('closes when a link is used, on the way back, and when the window grows', async ({
    page,
  }) => {
    await openParts(page)
    await openMenu(page).click()
    await menu(page).getByRole('link', { name: 'KEC IT Club, home page' }).click()
    await expect(page).toHaveURL('/')
    await expect(menu(page)).toBeHidden()

    await openMenu(page).click()
    await page.goBack()
    await expect(page).toHaveURL('/parts/frame')
    await expect(menu(page)).toBeHidden()

    await openMenu(page).click()
    await page.setViewportSize({ width: 1440, height: 900 })
    await expect(menu(page)).toBeHidden()
    await expect(homeLink(page)).toBeFocused()
    await page.getByRole('link', { name: 'KEC IT Club, home page' }).click()
    await expect(page).toHaveURL('/')
  })
})

test.describe('theme', () => {
  test.use({ colorScheme: 'light' })

  test('follows the device until the person chooses', async ({ page }) => {
    await page.goto('/')
    await expect(theme(page)).toHaveAttribute('data-theme', 'light')
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(theme(page)).toHaveAttribute('data-theme', 'dark')

    await page.getByRole('button', { name: 'Use light theme' }).click()
    await page.emulateMedia({ colorScheme: 'light' })
    await page.emulateMedia({ colorScheme: 'dark' })
    await expect(theme(page)).toHaveAttribute('data-theme', 'light')
  })

  testWithErrors(
    'a choice survives a reload without a flash, even before our scripts load',
    async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: 'Use dark theme' }).click()
      await expect(theme(page)).toHaveAttribute('data-theme', 'dark')

      await page.route('**/*.js', (route) => route.abort())
      await page.addInitScript(() => {
        const seen: (string | undefined)[] = []
        Object.assign(window, { seen })
        new MutationObserver(() => seen.push(document.documentElement.dataset.theme)).observe(
          document,
          { attributes: true, attributeFilter: ['data-theme'], subtree: true },
        )
      })
      await page.reload()
      await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(28, 28, 28)')
      await expect(page.getByRole('button', { name: 'Use light theme' })).toBeVisible()
      expect(await page.evaluate(() => (window as unknown as { seen: string[] }).seen)).toEqual([
        'dark',
      ])
    },
  )

  test('changes at once, without starting every fade on the page', async ({ page }) => {
    await page.goto('/')
    const running = await page.getByRole('button', { name: 'Use dark theme' }).evaluate(
      (button) =>
        new Promise<number>((done) => {
          if (button instanceof HTMLElement) button.click()
          requestAnimationFrame(() =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() =>
                done(document.getAnimations().filter((one) => one instanceof CSSTransition).length),
              ),
            ),
          )
        }),
    )
    expect(running).toBe(0)
    await expect(theme(page)).not.toHaveAttribute('data-theme-changing')
  })

  test('two open tabs stay in step, and so does the bar of the phone', async ({
    page,
    context,
  }) => {
    const other = await context.newPage()
    await Promise.all([page.goto('/'), other.goto('/parts/frame')])
    await page.getByRole('button', { name: 'Use dark theme' }).click()
    await expect(theme(other)).toHaveAttribute('data-theme', 'dark')

    const barColors = () =>
      page
        .locator('meta[name=theme-color]')
        .evaluateAll((tags) => [...new Set(tags.map((tag) => tag.getAttribute('content')))])
    expect(await barColors()).toEqual(['#1c1c1c'])
    await page.goto('/parts/frame')
    await expect(page.locator('dialog:modal')).toBeVisible()
    await page.keyboard.press('Escape')
    await page.getByRole('link', { name: 'KEC IT Club, home page' }).click()
    await expect(page).toHaveURL('/')
    await expect.poll(barColors).toEqual(['#1c1c1c'])
  })
})

test.describe('a notice and the browser history', () => {
  /** Home, reached from the page with the notice, which Next keeps mounted and hidden. */
  async function leaveTheNotice(page: Page) {
    await openParts(page)
    await homeLink(page).click()
    await expect(page).toHaveURL('/')
    await allowNotice(page)
    await page.goBack()
    await expect(notice(page)).toBeVisible()
  }
  async function expectFreeHomePage(page: Page) {
    await expect(page).toHaveURL('/')
    await expect(page.getByRole('heading', { name: 'Build. Innovate. Lead.' })).toBeVisible()
    await expect.poll(() => isBlocked(page)).toBe(false)
    await homeLink(page).click({ timeout: 10_000 })
  }

  test('leaving closes it, coming back opens it again', async ({ page }) => {
    await leaveTheNotice(page)
    await page.goForward()
    await expectFreeHomePage(page)
    await page.goBack()
    await expect(notice(page)).toBeVisible()
    expect(await isBlocked(page), 'a real dialog, not a dead box').toBe(true)
    await notice(page).getByRole('button', { name: 'Close notice' }).click()
    await expect(notice(page)).toBeHidden()

    await page.goForward()
    await expect(page).toHaveURL('/')
    await page.goBack()
    await expect(page).toHaveURL('/parts/frame')
    await page.waitForTimeout(300)
    await expect(notice(page)).toBeHidden()
  })

  test('it never stays over a page that has to load again', async ({ page }) => {
    await leaveTheNotice(page)
    await page.reload()
    await expect(notice(page)).toBeVisible()
    await page.goForward()
    await expectFreeHomePage(page)
  })
})

test.describe('a notice stays away', () => {
  const notToday = { before: '2025-12-31T23:59:00Z', after: '2099-01-01T00:01:00Z' }
  for (const [when, now] of Object.entries(notToday)) {
    test(`${when} its time`, async ({ page }) => {
      await page.clock.setFixedTime(new Date(now))
      await page.goto('/parts/frame', { waitUntil: 'networkidle' })
      await expect(page.getByRole('heading', { name: 'Page frame' })).toBeVisible()
      expect(await isBlocked(page)).toBe(false)
    })
  }

  test('while another dialog is open', async ({ page }) => {
    await page.addInitScript(() =>
      addEventListener('DOMContentLoaded', () => {
        const other = document.createElement('dialog')
        other.textContent = 'Another dialog'
        document.documentElement.append(other)
        other.showModal()
      }),
    )
    await page.goto('/parts/frame', { waitUntil: 'networkidle' })
    await expect(page.getByText('Another dialog')).toBeVisible()
    await expect(page.locator('dialog:modal')).toHaveCount(1)
    expect(await page.evaluate(() => localStorage.getItem('notice-0')), 'not used up').toBeNull()
  })

  test('when storage is switched off', async ({ page }) => {
    await page.addInitScript(() =>
      Object.defineProperty(window, 'localStorage', {
        get() {
          throw new DOMException('Switched off', 'SecurityError')
        },
      }),
    )
    await page.goto('/parts/frame', { waitUntil: 'networkidle' })
    await expect(page.getByRole('heading', { name: 'Page frame' })).toBeVisible()
    expect(await isBlocked(page)).toBe(false)
  })
})

test('a notice opens once per person and closes by keyboard', async ({ page }) => {
  await page.goto('/parts/frame')
  await expect(notice(page)).toBeFocused()
  await pressTab(page)
  await expect(notice(page).getByRole('button', { name: 'Close notice' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(notice(page)).toBeHidden()

  // Not "networkidle": Chrome refreshes stored prefetches after a reload and never reports the end.
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Page frame' })).toBeVisible()
  await page.waitForTimeout(300)
  await expect(notice(page)).toBeHidden()
})

test('a wrong address shows the way back inside the normal page frame', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  const response = await page.goto('/events/no/such/page')
  expect(response?.status()).toBe(404)
  await expect(page).toHaveTitle('Page not found | KEC IT Club')
  await expect(page.getByRole('main').getByRole('heading', { name: 'Wrong turn' })).toBeVisible()
  await expect(page.getByRole('contentinfo')).toBeVisible()
  await page.getByRole('link', { name: 'Go home' }).click()
  await expect(page).toHaveURL('/')
})

test('a page whose content is gone keeps the theme and its switch', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Use dark theme' }).click()

  const response = await page.goto('/parts/frame/gone')
  expect(response?.status()).toBe(404)
  await expect(page.getByRole('heading', { name: 'Wrong turn', level: 1 })).toBeVisible()
  await expect(page).toHaveTitle('Page not found | KEC IT Club')
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Use light theme' }).click()
  await expect(theme(page)).toHaveAttribute('data-theme', 'light')
})

testWithErrors(
  'a broken page says so, and "Try again" brings it back',
  async ({ page, context }) => {
    await openParts(page)
    await page.getByRole('button', { name: 'Break it' }).click()
    await expect(page.getByRole('heading', { name: 'Something broke', level: 1 })).toBeVisible()
    await expect(page.getByRole('contentinfo')).toBeVisible()

    await context.setOffline(true)
    await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible()
    await context.setOffline(false)

    await page.getByRole('main').getByRole('button', { name: 'Try again' }).click()
    await expect(page.getByRole('heading', { name: 'Page frame' })).toBeVisible()
  },
)

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    test.use({ colorScheme, reducedMotion: 'reduce' })
    const problems = async (page: Page) => {
      await page.waitForFunction(() => document.getAnimations().length === 0)
      const { violations } = await new AxeBuilder({ page }).analyze()
      return violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.target)}`)
    }

    test('no problems on the page, the notice, the menu and a wrong address', async ({ page }) => {
      await page.goto('/parts/frame')
      await expect(notice(page)).toBeVisible()
      expect(await problems(page)).toEqual([])
      await page.keyboard.press('Escape')
      await expect(notice(page)).toBeHidden()
      expect(await problems(page)).toEqual([])

      await page.goto('/no-such-page')
      expect(await problems(page)).toEqual([])

      await page.setViewportSize(phone)
      await openMenu(page).click()
      await expect(menu(page)).toBeVisible()
      expect(await problems(page)).toEqual([])
    })
  })
}

test('nothing is wider than a 320 px screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const width = () => page.evaluate(() => document.documentElement.scrollWidth)
  for (const path of ['/', '/no-such-page', '/parts/frame']) {
    await page.goto(path)
    expect(await width(), path).toBeLessThanOrEqual(320)
  }
  await expect(notice(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(notice(page)).toBeHidden()
  await openMenu(page).click()
  expect(await width(), 'menu').toBeLessThanOrEqual(320)
})

test.describe('text at 200%', () => {
  for (const width of [390, 320]) {
    test(`everything stays inside a ${width} px screen`, async ({ page }) => {
      await page.setViewportSize({ width, height: 844 })
      // Phones keep no room for a scroll bar. Linux does.
      const phone = 'html { font-size: 32px; scrollbar-gutter: auto }'
      const bigText = () => page.addStyleTag({ content: phone })
      const pageWidth = () => page.evaluate(() => document.documentElement.scrollWidth)
      for (const path of ['/', '/no-such-page']) {
        await page.goto(path)
        await bigText()
        expect(await pageWidth(), path).toBeLessThanOrEqual(width)
      }
      const themeButton = page.getByRole('button', { name: /^Use (dark|light) theme$/ })
      for (const part of [homeLink(page), themeButton, openMenu(page)]) {
        await expect(part).toBeInViewport({ ratio: 1 })
      }
      const logo = await homeLink(page).boundingBox()
      expect(logo?.width, 'the logo is not squeezed').toBeGreaterThan(200)
      await openMenu(page).click()
      await expect(menu(page)).toBeVisible()
      expect(await menu(page).evaluate((box) => box.scrollWidth), 'menu').toBeLessThanOrEqual(width)
      await expect(menu(page).getByRole('button', { name: 'Close menu' })).toBeInViewport({
        ratio: 1,
      })

      await page.goto('/parts/frame')
      await bigText()
      await expect(notice(page)).toBeVisible()
      const box = notice(page)
      expect(await box.evaluate((node) => node.scrollWidth - node.clientWidth), 'notice').toBe(0)
      await page.keyboard.press('Escape')
      const title = page.getByRole('heading', { name: 'Section title' })
      const titleBox = await title.boundingBox()
      const linkBox = await title.locator('..').getByRole('link').boundingBox()
      if (!titleBox || !linkBox) throw new Error('The section heading is missing')
      expect(linkBox.x + linkBox.width, 'See all').toBeLessThanOrEqual(width)
      expect(linkBox.y, 'below the title, not squeezed beside it').toBeGreaterThanOrEqual(
        titleBox.y + titleBox.height,
      )
    })
  }
})

test('a button changes color under the mouse', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a finger does not hover')
  await page.goto('/no-such-page')
  const button = page.getByRole('main').getByRole('link', { name: 'Go home' })
  const color = () => button.evaluate((node) => getComputedStyle(node).backgroundColor)
  const before = await color()
  await button.hover()
  await expect.poll(color).not.toBe(before)
})

testWithErrors('when the header itself breaks, a whole page still helps', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('theme', 'dark')
    const real = window.matchMedia.bind(window)
    window.matchMedia = (query) => {
      if (query.includes('75rem') && !('repaired' in window)) throw new Error('Secret detail')
      return real(query)
    }
  })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Something broke', level: 1 })).toBeVisible()
  await expect(page).toHaveTitle('Something broke | KEC IT Club')
  await expect(page.getByRole('banner')).toHaveCount(0)
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('body')).not.toContainText('Secret detail')

  await page.evaluate(() => Object.assign(window, { repaired: true }))
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { name: 'Build. Innovate. Lead.' })).toBeVisible()
  await expect(page.getByRole('banner')).toBeVisible()
  await expect(theme(page)).toHaveAttribute('data-theme', 'dark')
})
