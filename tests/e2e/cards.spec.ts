import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from '../support/browser'

const sizes = { computer: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } }

for (const theme of ['light', 'dark'] as const) {
  for (const [name, viewport] of Object.entries(sizes)) {
    test.describe(`${theme}, ${name}`, () => {
      test.use({ viewport, colorScheme: theme, contextOptions: { reducedMotion: 'reduce' } })

      test('every card passes the accessibility scan', async ({ page }) => {
        await page.goto('/parts/cards')
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations.map(({ id, nodes }) => [id, ...nodes.map((node) => node.html)])).toEqual(
          [],
        )
      })
    })
  }
}

test('a card is one link with a short name, and the whole card is that link', async ({ page }) => {
  await page.goto('/parts/cards')
  const cards = {
    'Made-up Hackathon': '/events/winter-hackathon',
    'Your first CTF': '/guides/your-first-ctf',
    'Talk night': '/gallery/talk-night',
  }
  for (const [name, address] of Object.entries(cards)) {
    const card = page.getByRole('article').filter({ hasText: name }).first()
    await card.scrollIntoViewIfNeeded()
    await expect(card.getByRole('link')).toHaveCount(1)
    await expect(card.getByRole('link', { name, exact: true })).toHaveAttribute('href', address)
    const corners = await card.evaluate((element) => {
      const { left, top, right, bottom } = element.getBoundingClientRect()
      return [
        document.elementFromPoint(left + 8, Math.max(top + 8, 100)),
        document.elementFromPoint(right - 8, Math.min(bottom - 8, innerHeight - 8)),
      ].map((hit) => hit?.closest('a')?.getAttribute('href'))
    })
    expect(corners).toEqual([address, address])
  }
})

test('a pressed card gets darker on top of its own color', async ({ page }) => {
  await page.goto('/parts/cards')
  const card = page.getByRole('article').filter({ hasText: 'Made-up Hackathon' }).first()
  const color = await card.evaluate((one) => getComputedStyle(one).backgroundColor)
  await card.hover()
  await page.mouse.down()
  await expect(card).toHaveCSS('background-image', /linear-gradient/)
  await expect(card).toHaveCSS('background-color', color)
  await page.mouse.move(0, 0)
  await page.mouse.up()
})

/** The cards alone, without the header and the footer. Wider than the screen means a sideways scroll. */
const contentWidth = (page: Page) => page.locator('main').evaluate((main) => main.scrollWidth)

const openAfterOpening = async (page: Page) => {
  await page.goto('/parts/cards')
  await expect(page.locator('[data-opening]')).toHaveCount(0)
}
const openAt = async (page: Page, width: number) => {
  await page.setViewportSize({ width, height: 800 })
  await openAfterOpening(page)
  // Linux keeps room for a scroll bar, which a phone does not have.
  await page.addStyleTag({ content: 'html { scrollbar-gutter: auto }' })
}

for (const width of [320, 390, 768]) {
  test(`words without a space stay on the screen at ${width}`, async ({ page }) => {
    await openAt(page, width)
    expect(await contentWidth(page)).toBe(width)
    await page.evaluate((word) => {
      const fill = (place: Element, length: number) => {
        const texts = document.createTreeWalker(place, NodeFilter.SHOW_TEXT)
        while (texts.nextNode()) texts.currentNode.nodeValue = word.slice(0, length)
      }
      for (const one of document.querySelectorAll('article :is(h3, p)')) fill(one, 60)
      for (const one of document.querySelectorAll('#covers')) fill(one, 40)
    }, 'Internationalization'.repeat(3))
    expect(await contentWidth(page)).toBe(width)
  })
}

for (const width of [320, 390]) {
  test(`letters twice as big stay on the screen at ${width}`, async ({ page }) => {
    await openAt(page, width)
    await page.evaluate(() => (document.documentElement.style.fontSize = '32px'))
    expect(await contentWidth(page)).toBe(width)
  })
}

test('every strip is one row on a phone', async ({ page }) => {
  await openAt(page, 390)
  for (const name of ['Open event', 'Save a seat', 'See scores', 'See photos', 'Join Discord']) {
    const strip = page.getByRole('link', { name }).locator('..')
    await expect(strip, name).toHaveJSProperty('offsetHeight', 72)
  }
})

test.describe('less motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('nothing moves, blinks or waits', async ({ page }) => {
    for (const address of ['/parts/cards/loader', '/parts/cards']) {
      await page.goto(address)
      await page.waitForLoadState('networkidle')
      await page.mouse.move(40, 300)
      await page.waitForTimeout(500)
      const moving = await page.evaluate(() =>
        document
          .getAnimations()
          .filter((one) => one.playState === 'running' && one.timeline === document.timeline)
          .map((one) => (one instanceof CSSAnimation ? one.animationName : 'transition')),
      )
      expect(moving, address).toEqual([])
    }
    await expect(page.locator('[data-eyes]')).toHaveAttribute('data-eyes', 'rest')
    const faded = await page
      .locator('main section')
      .evaluateAll((all) => all.filter((one) => !one.checkVisibility({ opacityProperty: true })))
    expect(faded).toHaveLength(0)
  })
})

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('every section and the headline are visible', async ({ page, request }) => {
    const html = await (await request.get('/parts/cards')).text()
    expect(html).toContain('and artwork.')
    await page.goto('/parts/cards')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect(page.locator('[data-reveal]')).toHaveCount(0)
    for (const name of ['Event cards', 'Team', 'Empty sections', 'The yak']) {
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    }
  })
})

test('a section below the screen rises once, and a visible one never waits', async ({ page }) => {
  await page.goto('/parts/cards')
  const partners = page.locator('[data-reveal]').filter({ hasText: 'With support from' })
  await expect(partners).toHaveAttribute('data-reveal', 'wait')
  expect(
    await page
      .locator('[data-reveal="wait"]')
      .evaluateAll((all) =>
        all.filter((one) => one.getBoundingClientRect().top < innerHeight - 24),
      ),
  ).toHaveLength(0)
  await partners.scrollIntoViewIfNeeded()
  await expect(partners).toHaveAttribute('data-reveal', 'done')
  await expect(partners).toHaveCSS('opacity', '1')
  await page.evaluate(() => scrollTo(0, 0))
  await expect(partners).toHaveAttribute('data-reveal', 'done')
})

test('a printed page shows the sections that still wait, and cuts no card in two', async ({
  page,
}) => {
  await openAfterOpening(page)
  const team = page.locator('[data-reveal]').filter({ hasText: 'Vice President' })
  await expect(team).toHaveAttribute('data-reveal', 'wait')
  await expect(team).toHaveCSS('opacity', '0')
  await page.emulateMedia({ media: 'print' })
  await expect(team).toHaveAttribute('data-reveal', 'wait')
  await expect(team).toHaveCSS('opacity', '1')
  await expect(team).toHaveCSS('translate', 'none')
  const cut = await page
    .getByRole('article')
    .evaluateAll((all) => all.filter((one) => getComputedStyle(one).breakInside !== 'avoid').length)
  expect(cut).toBe(0)
})

test('the first moment of the opening already shows the headline', async ({ page }) => {
  await openAfterOpening(page)
  const opacity = await page.evaluate(() => {
    const title = document.querySelector('h1')
    title?.closest('section')?.parentElement?.setAttribute('data-opening', 'true')
    for (const one of document.getAnimations()) {
      if (one.timeline !== document.timeline) continue
      one.pause()
      one.currentTime = 0
    }
    return [title, title?.nextElementSibling].map((one) => one && getComputedStyle(one).opacity)
  })
  expect(opacity, 'the headline and the text under it').toEqual(['1', '0'])
})

test('the opening plays once, and its headline is never hidden', async ({ page, request }) => {
  expect(await (await request.get('/parts/cards')).text()).toContain('data-opening="true"')
  await page.goto('/parts/cards')
  const hero = page.locator('[data-opening]')
  await expect(page.getByRole('heading', { level: 1 })).toHaveCSS('opacity', '1')
  await expect(hero).toHaveCount(0)
  await page.getByRole('link', { name: 'See the small parts' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Parts' })).toBeVisible()
  await page.goBack()
  await expect(page.getByRole('heading', { level: 1, name: 'and artwork.' })).toBeVisible()
  await expect(hero).toHaveCount(0)
})

test('the scroll cue goes to the next section and moves the focus there', async ({ page }) => {
  // While the cue still rises, Playwright tries again and scrolls the page itself, and then the cue leaves.
  await openAfterOpening(page)
  await page.getByRole('link', { name: 'Scroll to explore' }).click()
  await expect(page.locator('#covers')).toBeFocused()
  await expect.poll(() => page.evaluate(() => scrollY)).toBeGreaterThan(200)
})

test('the arrow of the cue stops when the cue is gone', async ({ page }) => {
  await openAfterOpening(page)
  const bouncing = () =>
    page.evaluate(() =>
      document
        .getAnimations()
        .filter((one) => one instanceof CSSAnimation && one.animationName.includes('bounce'))
        .map(({ effect }) => effect instanceof KeyframeEffect && effect.target?.tagName),
    )
  expect(await bouncing(), 'moving an svg makes the browser work all the time').toEqual(['SPAN'])
  await page.evaluate(() => scrollTo(0, 100))
  await expect.poll(bouncing).toEqual([])
  await page.evaluate(() => scrollTo(0, 0))
  await expect.poll(bouncing).toEqual(['SPAN'])
  await page.setViewportSize({ width: 1280, height: 300 })
  await page.evaluate(() => scrollTo(0, 10))
  await expect.poll(bouncing, 'below the screen').toEqual([])
})

test('the pupils follow a mouse and rest when it leaves', async ({ page, isMobile }) => {
  test.skip(isMobile, 'a phone has no mouse')
  await page.goto('/parts/cards')
  const yak = page.locator('[data-eyes]')
  await expect(page.locator('[data-opening]')).toHaveCount(0)
  await expect(async () => {
    await page.mouse.move(20, 300)
    await page.mouse.move(30, 310)
    await expect(yak).toHaveAttribute('data-eyes', 'watch', { timeout: 300 })
  }).toPass()
  const pupils = yak.locator('g')
  await expect
    .poll(() => pupils.evaluate((one) => parseFloat(one.style.translate)))
    .toBeLessThan(-5)
  await page.evaluate(() => document.documentElement.dispatchEvent(new Event('pointerleave')))
  await expect(yak).toHaveAttribute('data-eyes', 'rest')

  await page.mouse.move(40, 320)
  await expect(yak).toHaveAttribute('data-eyes', 'watch')
  await page.evaluate(() => scrollTo(0, 2000))
  await expect(yak).toHaveAttribute('data-eyes', 'rest')
  await page.mouse.move(60, 340)
  await page.waitForTimeout(100)
  await expect(yak, 'off the screen').toHaveAttribute('data-eyes', 'rest')
})

test('the pupils rest on a phone, where a finger is not a mouse', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'only a phone has no mouse')
  await openAfterOpening(page)
  await page.evaluate(() => {
    const finger = { clientX: 20, clientY: 300, pointerType: 'touch', bubbles: true }
    document.body.dispatchEvent(new PointerEvent('pointermove', finger))
  })
  await page.waitForTimeout(100)
  await expect(page.locator('[data-eyes]')).toHaveAttribute('data-eyes', 'rest')
})

test('the loader stays hidden for 300 ms', async ({ page }) => {
  await page.goto('/parts/cards/loader')
  const seen = await page.evaluate(() => {
    const loader = document.querySelector<HTMLElement>('[role=status][data-theme=dark]')
    if (!loader) return null
    // From the start again: on a slow computer it has ended before anyone looks.
    loader.style.animation = 'none'
    loader.getBoundingClientRect()
    loader.style.animation = ''
    const wait = loader.getAnimations()[0]
    if (!wait) return null
    wait.pause()
    return [290, 302].map((time) => {
      wait.currentTime = time
      return getComputedStyle(loader).visibility
    })
  })
  expect(seen).toEqual(['hidden', 'visible'])
})
