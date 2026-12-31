import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { awake, expect, test } from '../support/browser'

const hour = 3_600_000
const addresses = [
  '/dristi',
  '/dristi/hackathon',
  '/dristi/ctf',
  '/dristi/ctf/look-behind-the-page',
  '/dristi/games',
  '/dristi/register',
  '/events/dristi-ctf',
  '/events/dristi',
]
const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)
const heading = (page: Page, name: string | RegExp) => page.getByRole('heading', { name })
const rows = (page: Page) =>
  page.getByRole('list', { name: 'Teams by points' }).getByRole('listitem')
/** For tests in which a request fails on purpose, because Chrome writes that into the console. */
const testWithErrors = test.extend({ consoleGuard: async ({}, provide) => provide() })

/** The made-up dates move along with today, so a test reads them from the page. */
async function moment(page: Page, part: string, name: 'startsAt' | 'endsAt') {
  const html = await (await page.request.get(`/events/dristi${part}`)).text()
  const [, at] = html.match(new RegExp(`${name}\\\\":\\\\"([^"\\\\]+)`)) ?? []
  expect(at, name).toBeTruthy()
  return Date.parse(at!)
}

/** Opens a page as if it were later. An earlier time does not work: the page corrects a slow clock. */
async function openAt(page: Page, path: string, time: number) {
  await page.clock.install({ time })
  await page.goto(path)
}

/** The made-up CTF can be over by now. This page says that it runs for one more day. */
async function keepRunning(page: Page, part: string, now: number) {
  const written = (time: number) => new Date(time).toISOString().slice(0, 19)
  const starts = written(await moment(page, part, 'startsAt'))
  const ends = written(await moment(page, part, 'endsAt'))
  await page.route(/\/dristi\/ctf$/, async (route) => {
    const response = await route.fetch()
    const html = await response.text()
    const body = html
      .replaceAll(starts, written(now - hour))
      .replaceAll(ends, written(now + 24 * hour))
    await route.fulfill({ response, body })
  })
}

const noPoints = { at: '', event: 1, teams: [] }
const team = (id: number, name: string, points: number, place: number, solved: number[] = []) => ({
  ...{ id, name, points, place },
  ...{ people: 3, solved },
})
const ctfBoard = (at: number, teams: ReturnType<typeof team>[]) => ({
  at: new Date(at).toISOString(),
  event: 1,
  teams,
  challenges: [],
  latest: [],
  lines: [],
})

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })
    for (const path of addresses) {
      test(`${path} has one headline and no problems`, async ({ page }) => {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
        const { violations } = await new AxeBuilder({ page }).analyze()
        expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target}`)).toEqual([])
      })
    }

    test('empty boards have no problems either', async ({ page }) => {
      await page.route('/api/live/ctf', (route) =>
        route.fulfill({ json: { ...noPoints, challenges: [], latest: [], lines: [] } }),
      )
      await page.goto('/dristi/ctf')
      await expect(heading(page, 'No scores yet')).toBeVisible()
      const { violations } = await new AxeBuilder({ page }).analyze()
      expect(violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target}`)).toEqual([])
    })
  })
}

test('nothing is wider than a 320 px screen, also with text at 200%', async ({ page }) => {
  test.setTimeout(60_000)
  await page.setViewportSize({ width: 320, height: 640 })
  for (const path of addresses) {
    await page.goto(path)
    expect(await width(page), path).toBeLessThanOrEqual(320)
    await page.addStyleTag({ content: 'html { font-size: 32px }' })
    expect(await width(page), `${path}, large text`).toBeLessThanOrEqual(320)
  }
})

test('after three days the festival is over, and its boards stay', async ({ page }) => {
  await openAt(page, '/dristi', (await moment(page, '-games', 'endsAt')) + 72 * hour)
  await expect(page.getByText(/^It ended on /)).toBeVisible()
  await page.getByRole('link', { name: 'See the boards' }).click()
  await expect(heading(page, 'The boards')).toBeInViewport()
})

test.describe('the opening', () => {
  const opens = (page: Page) =>
    page.evaluate(() => document.documentElement.hasAttribute('data-dristi-opening'))

  test('plays once for each person', async ({ page }) => {
    await page.addInitScript(() => {
      new MutationObserver(() => {
        if (document.documentElement?.hasAttribute('data-dristi-opening'))
          Object.assign(window, { sawOpening: true })
      }).observe(document, { attributes: true, subtree: true })
    })
    const saw = () => page.evaluate(() => 'sawOpening' in window)
    await page.goto('/dristi')
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    await expect.poll(() => opens(page)).toBe(false)
    expect(await saw()).toBe(true)
    await page.reload()
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await saw()).toBe(false)
  })

  test('never swallows a press', async ({ page, viewport }) => {
    await page.setViewportSize({ width: viewport!.width, height: 1400 })
    await page.goto('/dristi')
    await page.locator('html[data-dristi-opening]').waitFor()
    const link = page.getByRole('link', { name: /^(See the (plan|boards)|Register a team)$/ })
    const { x, y, height } = (await link.first().boundingBox())!
    // Near the lower edge, where a button that jumps up slips away between press and release.
    await page.mouse.click(x + 20, y + height - 5)
    await expect(page).toHaveURL(/#|register/)
  })

  test('ends with the first key', async ({ page }) => {
    // Time stands still, so only a key can end it.
    await page.clock.install({ time: new Date('2027-01-01T00:00:00Z') })
    await page.clock.pauseAt(new Date('2027-01-01T00:00:01Z'))
    await page.goto('/dristi')
    expect(await opens(page)).toBe(true)
    await expect(async () => {
      await page.keyboard.press('Tab')
      expect(await opens(page)).toBe(false)
    }).toPass()
  })

  test.describe('with less motion', () => {
    test.use({ contextOptions: { reducedMotion: 'reduce' } })
    test('nothing moves', async ({ page }) => {
      await page.goto('/dristi')
      const moving = await page.evaluate(
        () => document.getAnimations().filter((one) => one.playState === 'running').length,
      )
      expect(moving).toBe(0)
    })
  })
})

testWithErrors(
  'a board asks again, shows who moved, and keeps the old one when asking fails',
  async ({ page }) => {
    const now = Date.now() + hour
    await keepRunning(page, '-ctf', now)
    const [red, blue] = ['Red Test', 'Blue Test']
    // Asks after 40 seconds each time. Earlier, the fast clock below would end the request before its answer.
    await page.addInitScript(() => {
      Math.random = () => 0.999
    })
    let answer: object | null = ctfBoard(now, [team(1, red, 300, 1), team(2, blue, 200, 2)])
    await page.route('/api/live/ctf', (route) =>
      answer ? route.fulfill({ json: answer }) : route.fulfill({ status: 503 }),
    )
    await openAt(page, '/dristi/ctf', now)
    await expect(rows(page)).toHaveCount(2)
    await expect(rows(page).first()).toContainText('Place 1')
    await expect(rows(page).first()).toContainText(red)

    answer = ctfBoard(now + 40_000, [team(2, blue, 400, 1), team(1, red, 300, 2)])
    await page.clock.runFor(41_000)
    await expect(rows(page).first()).toContainText(blue)
    await expect(rows(page).first()).toContainText('400 points')
    await expect(rows(page).first().getByText('up')).toBeAttached()
    await expect(page.getByText(/^Updated /)).toBeVisible()

    answer = null
    await page.clock.runFor(4 * 60_000)
    await expect(rows(page).first()).toContainText(blue)
    await expect(page.getByText(/^No new scores since .*We keep trying\.$/)).toBeVisible()
  },
)

test('a long board starts with ten teams and shows the others after a press', async ({ page }) => {
  const teams = Array.from({ length: 25 }, (_, n) => team(n + 1, `Team ${n + 1}`, 90 - n, n + 1))
  await page.route('/api/live/ctf', (route) => route.fulfill({ json: ctfBoard(Date.now(), teams) }))
  await page.goto('/dristi/ctf')
  await expect(rows(page)).toHaveCount(10)
  await page.getByRole('button', { name: 'Show all 25 teams' }).press('Enter')
  await expect(rows(page)).toHaveCount(25)
  await page.getByRole('button', { name: 'Show only the first 10' }).press('Enter')
  await expect(rows(page)).toHaveCount(10)
})

test('after the end a page says nothing about today', async ({ page }) => {
  await openAt(page, '/dristi/games', (await moment(page, '-games', 'startsAt')) + hour)
  await expect(heading(page, 'Playing today?')).toBeVisible()
  await expect(heading(page, 'Before you play')).toBeVisible()
  await page.clock.pauseAt((await moment(page, '-games', 'endsAt')) + 1)
  await expect(heading(page, 'Did you play?')).toBeVisible()
  await expect(heading(page, 'Before you play')).toHaveCount(0)
  for (const path of ['/dristi/games', '/dristi/hackathon']) {
    await page.goto(path)
    await expect(heading(page, 'Did you play?')).toBeVisible()
    const space = await page.evaluate(() => {
      const last = [...document.querySelectorAll('main section, main ul')].map(
        (one) => one.getBoundingClientRect().bottom,
      )
      return document.querySelector('footer')!.getBoundingClientRect().top - Math.max(...last)
    })
    expect(space, path).toBeGreaterThan(40)
  }
})

test('a challenge opens from the board, and the way back works', async ({ page }) => {
  await page.goto('/dristi/ctf')
  await page.getByRole('link', { name: 'Look behind the page, 100 points' }).click()
  await expect(page).toHaveURL('/dristi/ctf/look-behind-the-page')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Look behind the page')
  await page.getByText('Hint 1').click()
  await expect(page.getByText('Every browser can show you the source of a page.')).toBeVisible()
  await page.getByRole('link', { name: 'Back to the board' }).click()
  await expect(page).toHaveURL('/dristi/ctf')
})

test('an unknown, hidden or later challenge is not found from the first visit on', async ({
  page,
}) => {
  expect((await page.goto('/dristi/ctf/no-such-thing'))?.status()).toBe(404)
  await expect(page.locator('meta[name=robots]').first()).toHaveAttribute('content', 'noindex')
})

test('a filter shows the board and the bracket of one game', async ({ page }) => {
  await page.goto('/dristi/games')
  await expect(heading(page, /bracket$/)).toHaveCount(2)
  const chess = page.getByRole('button', { name: 'Chess', exact: true })
  await awake(chess)
  await chess.press('Enter')
  await expect(heading(page, /bracket$/)).toHaveText(['Chess bracket'])
  await expect(rows(page)).toHaveCount(4)
  const matches = page.getByRole('region', { name: 'Chess matches' })
  await expect(matches.getByText('Quiet Knights, winner')).toBeVisible()
  await expect(matches.getByText('To be decided')).toBeVisible()
})

test('the page of a team event leads to the team form and never asks for one person', async ({
  page,
}) => {
  const starts = await moment(page, '-games', 'startsAt')
  await openAt(page, '/events/dristi-games', starts - 24 * hour)
  await expect(page.getByLabel('Full name')).toHaveCount(0)
  await page.getByRole('link', { name: 'Register a team' }).click()
  await expect(page).toHaveURL('/dristi/register?event=games')
  await expect(page.getByRole('radio', { name: 'Games' })).toBeChecked()
})

testWithErrors(
  'the form for the team code comes on a press, without a jump, and says when it did not load',
  async ({ page }) => {
    const box = page.getByRole('region', { name: 'Your team' })
    const open = box.getByRole('button', { name: 'Enter team code' })
    const height = async () => (await box.boundingBox())!.height
    await page.goto('/dristi/ctf', { waitUntil: 'networkidle' })
    const before = await height()

    let net: 'off' | 'slow' = 'off'
    const waiting: (() => void)[] = []
    await page.route('**/_next/static/**/*.js', async (route) => {
      if (net === 'off') return route.abort()
      await new Promise<void>((resolve) => waiting.push(resolve))
      await route.continue()
    })
    await open.focus()
    await open.press('Enter')
    await expect(box.getByRole('alert')).toContainText('The form did not load')
    await expect(open).toBeFocused()

    net = 'slow'
    await open.press('Enter')
    await expect(open).toHaveAttribute('aria-busy', 'true')
    await expect(box.getByRole('status')).toHaveText('Loading the form')
    await expect(box.getByRole('alert')).toHaveCount(0)
    expect(await height()).toBe(before)
    await expect
      .poll(async () => {
        for (const arrive of waiting.splice(0)) arrive()
        return box.getByLabel('Team code').count()
      })
      .toBe(1)
    await expect(box.getByLabel('Team code')).toBeFocused()
    expect(await height()).toBe(before)
    const { violations } = await new AxeBuilder({ page })
      .include('[aria-label="Your team"]')
      .analyze()
    expect(violations.map(({ id }) => id)).toEqual([])
    expect(await width(page)).toBeLessThanOrEqual(page.viewportSize()!.width)
  },
)

testWithErrors('a known team stays on the page when the rest does not load', async ({ page }) => {
  await page.goto('/dristi/ctf')
  const { event } = await (await page.request.get('/api/live/ctf')).json()
  const known = JSON.stringify({ id: 1, name: 'Made Up', event, arena: 'ctf' })
  await page.evaluate((team) => localStorage.setItem('dristi-ctf', team), known)
  const used = new Set<string>()
  page.on('request', (request) => used.add(request.url()))
  const box = page.getByRole('region', { name: 'Your team' })
  await page.reload()
  await expect(box.getByRole('button', { name: 'Not your team?' })).toBeEnabled()
  await expect(box.locator('[aria-busy]')).toHaveCount(0)
  const html = await (await page.request.get('/dristi/ctf')).text()
  const extra = [...used].filter(
    (url) => url.endsWith('.js') && !html.includes(new URL(url).pathname),
  )
  await page.route(
    (url) => extra.includes(url.href),
    (route) => route.abort(),
  )
  await page.reload()
  await expect(box).toContainText('Not your team? Load the page again.')
  await expect(box).toContainText('Made Up')
})

test('registration that is over says so for each event', async ({ page }) => {
  await openAt(page, '/dristi/register', (await moment(page, '-games', 'endsAt')) + hour)
  await expect(heading(page, 'Registration is not open')).toBeVisible()
  await expect(page.getByText('Games: registration is closed')).toBeVisible()
  await expect(page.getByLabel('Team name')).toHaveCount(0)
})

test('without JavaScript the boards, the plan and a challenge are there', async ({ browser }) => {
  const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
  await page.goto('/dristi')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dristi 4.0')
  // Four when the made-up data was made around midnight.
  await expect(page.getByRole('heading', { name: /^(Three|Four) days$/ })).toBeVisible()
  await page.goto('/dristi/ctf')
  await expect(rows(page).first()).toContainText('Null Pointers')
  await expect(page.locator('noscript p').filter({ visible: true })).toContainText(
    'needs JavaScript',
  )
  await expect(page.getByRole('button', { name: 'Enter team code' })).toBeHidden()
  await page.goto('/dristi/ctf/look-behind-the-page')
  await expect(heading(page, 'Your answer')).toBeVisible()
})

// The countdown on /parts/cards is part of a page that was built earlier, as on /dristi.
test.describe('the countdown', () => {
  const tiles = (page: Page) => page.locator('[data-number]')
  const left = async (page: Page) => {
    const [days, hours, minutes, seconds] = (await tiles(page).allTextContents()).map(Number)
    return (((days! * 24 + hours!) * 60 + minutes!) * 60 + seconds!) * 1000
  }
  const target = async (page: Page) =>
    Date.parse((await page.locator('time:near([data-number])').first().getAttribute('datetime'))!)
  const isRight = async (page: Page) =>
    Math.abs((await target(page)) - (await page.evaluate(() => Date.now())) - (await left(page)))

  test('is right on an old page before React wakes up, and goes on without an error', async ({
    page,
  }) => {
    await page.goto('/parts/cards')
    const later = (await target(page)) - 5 * 24 * hour - 90_000
    // Time stands still, however long the page takes to open.
    await page.clock.install({ time: later })
    await page.clock.pauseAt(later + 1000)
    // Only the page itself, as in the moment of the first paint.
    await page.route('**/_next/static/**/*.js', (route) => route.fulfill({ body: '' }))
    await page.goto('/parts/cards')
    await expect(tiles(page).first()).toHaveText('05')
    expect(await isRight(page)).toBeLessThan(3000)

    await page.unroute('**/_next/static/**/*.js')
    await page.goto('/parts/cards')
    const before = await left(page)
    await page.clock.runFor(4000)
    expect(before - (await left(page))).toBeGreaterThanOrEqual(3000)
    expect(await isRight(page)).toBeLessThan(2000)
  })

  test('fits at 320 px with large text, and rests its seconds for less motion', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.setViewportSize({ width: 320, height: 640 })
    await page.goto('/parts/cards')
    await expect(page.getByText('minutes', { exact: true })).toBeVisible()
    await expect(page.getByText('seconds', { exact: true })).toBeHidden()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(page.getByText('seconds', { exact: true })).toBeVisible()
    await page.addStyleTag({ content: ':root { font-size: 200% }' })
    const cut = await tiles(page).evaluateAll((all) =>
      all.some((one) => one.scrollWidth > one.clientWidth),
    )
    expect(cut).toBe(false)
  })

  test('is a date in words without JavaScript', async ({ browser }) => {
    const page = await (await browser.newContext({ javaScriptEnabled: false })).newPage()
    await page.goto('/parts/cards')
    await expect(tiles(page).first()).toBeHidden()
    await expect(page.locator('time:near(:text("Registration closes"))').first()).toBeVisible()
  })
})
