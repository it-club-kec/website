import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from '../support/browser'
import { sql, tag } from '../support/sql'

const addresses = ['/gallery', '/gallery/talk-night']
const mine = `album${tag()}`
const width = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

/** Made-up photos: the rows are real, the files come from here. */
async function makeAlbum(page: Page, photos: number) {
  const slug = `${mine}-${tag()}`
  sql(`with album as (
      insert into public.albums (slug, title, held_on, agreed, state)
      values ('${slug}', 'Made up album', '2026-07-17', true, 'published') returning id
    ), files as (
      insert into public.media (owner, bucket, path, alt, width, height, state)
      select (select user_id from public.staff_accounts limit 1), 'gallery', '${slug}/' || n || '.webp',
        'Made up photo ' || n, 1200, 630, 'ready' from generate_series(1, ${photos}) n returning id
    ) insert into public.photos (album_id, media_id, sort_order) select album.id, files.id, files.id from album, files`)
  const body = readFileSync('public/art/share/website-color.png')
  await page.route(`**/gallery/${slug}/*.webp`, (route) =>
    route.fulfill({ body, contentType: 'image/png' }),
  )
  return `/gallery/${slug}`
}
test.afterAll(() => {
  sql(`delete from public.albums where slug like '${mine}-%';
    delete from public.media where path like '${mine}-%'`)
})

const viewer = (page: Page) => page.getByRole('dialog')
const photo = (page: Page, number: number) =>
  page.getByRole('main').getByRole('button', { name: `Photo ${number}: Made up photo ${number}` })

async function findProblems(page: Page) {
  // Half faded in, a colour is not the one that people read.
  await page.waitForFunction(() => document.getAnimations().length === 0)
  const { violations } = await new AxeBuilder({ page }).analyze()
  return violations.map(({ id, nodes }) => `${id}: ${nodes[0]?.target}`)
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`accessibility, ${colorScheme}`, () => {
    test.use({ colorScheme, contextOptions: { reducedMotion: 'reduce' } })
    for (const path of addresses) {
      test(`${path} has one headline and no problems`, async ({ page }) => {
        await page.goto(path)
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1)
        expect(await findProblems(page)).toEqual([])
      })
    }
    test('@db an album with photos has no problems, closed and open', async ({ page }) => {
      await page.goto(await makeAlbum(page, 3))
      expect(await findProblems(page)).toEqual([])
      await photo(page, 1).click()
      await expect(viewer(page)).toBeVisible()
      expect(await findProblems(page)).toEqual([])
    })
  })
}

test('nothing is wider than a 320 px screen, also with text at 200%', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const path of addresses) {
    await page.goto(path)
    expect(await width(page), path).toBeLessThanOrEqual(320)
    await page.addStyleTag({ content: 'html { font-size: 32px }' })
    expect(await width(page), `${path}, large text`).toBeLessThanOrEqual(320)
  }
})

test('@db with a long title and text at 200% the photo stays, and every button can be reached', async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 640 })
  const address = await makeAlbum(page, 2)
  sql(`update public.albums set title = 'Made up album of a workshop with a very long name for students'
    where slug = '${address.split('/').at(-1)}'`)
  await page.goto(address)
  await page.addStyleTag({ content: 'html { font-size: 32px }' })
  await photo(page, 1).click()
  const picture = await viewer(page).getByRole('img').boundingBox()
  expect(picture?.height).toBeGreaterThan(120)
  for (const name of ['Close', 'Next photo']) {
    const button = viewer(page).getByRole('button', { name })
    await button.scrollIntoViewIfNeeded()
    await expect(button).toBeInViewport({ ratio: 1 })
  }
})

test('an album without photos does not count them, and the menu marks "Events"', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/gallery')
  await expect(page.getByRole('link', { name: 'Talk night', exact: true })).toBeVisible()
  await expect(page.getByText('0 photos')).toHaveCount(0)
  for (const path of addresses) {
    await page.goto(path)
    const marked = page.getByRole('navigation', { name: 'Main' }).locator('[aria-current]')
    await expect(marked).toHaveText('Events')
    await expect(marked).toHaveAttribute('aria-current', 'true')
  }
})

test('a filter shows only its albums', async ({ page }) => {
  await page.goto('/gallery')
  const album = (name: string) => page.getByRole('link', { name, exact: true })
  await page.getByRole('button', { name: 'Talks' }).click()
  await expect(album('Talk night')).toBeVisible()
  await expect(album('Summer games day')).toHaveCount(0)
  await page.getByRole('button', { name: 'Workshops' }).click()
  await expect(page.getByText('No photos of this yet')).toBeVisible()
  await page.getByRole('button', { name: 'All' }).click()
  await expect(album('Summer games day')).toBeVisible()
})

test('@db photos open, turn and close with the keyboard only', async ({ page }) => {
  await page.goto(await makeAlbum(page, 3))
  await photo(page, 2).focus()
  await page.keyboard.press('Enter')
  await expect(viewer(page)).toHaveAccessibleName('Made up album, 2 of 3')
  const picture = viewer(page).getByRole('img')
  await expect(picture).toHaveAttribute('src', /\/2\.webp$/)
  await page.keyboard.press('ArrowRight')
  await expect(picture).toHaveAccessibleName('Made up photo 3')
  await page.keyboard.press('ArrowRight')
  await expect(viewer(page)).toHaveAccessibleName('Made up album, 1 of 3')
  await page.keyboard.press('ArrowLeft')
  await expect(viewer(page)).toHaveAccessibleName('Made up album, 3 of 3')
  await page.keyboard.press('Escape')
  await expect(viewer(page)).toBeHidden()
  await expect(photo(page, 2)).toBeFocused()
})

test('@db going back closes the photo and stays in the album', async ({ page }) => {
  await page.goto('/gallery')
  const address = await makeAlbum(page, 2)
  await page.goto(address)
  await photo(page, 1).click()
  await expect(viewer(page)).toBeVisible()
  await page.goBack()
  await expect(viewer(page)).toBeHidden()
  await expect(page).toHaveURL(address)

  await photo(page, 1).click()
  await viewer(page).getByRole('button', { name: 'Close' }).click()
  await expect(viewer(page)).toBeHidden()
  await expect(page).toHaveURL(address)
  await page.goBack()
  await expect(page).toHaveURL('/gallery')
})

test('@db a swipe turns the photo, and a small or slanted move does not', async ({ page }) => {
  await page.goto(await makeAlbum(page, 3))
  await photo(page, 1).click()
  const swipe = (x: number, y: number) =>
    viewer(page)
      .getByRole('img')
      .evaluate(
        (target, [byX, byY]) => {
          // Safari and Firefox do not let a script make a TouchEvent.
          const send = (type: string, touches: object[], changedTouches: object[]) =>
            target.dispatchEvent(
              Object.assign(new Event(type, { bubbles: true }), { touches, changedTouches }),
            )
          const start = { clientX: 200, clientY: 300 }
          send('touchstart', [start], [start])
          send('touchend', [], [{ clientX: 200 + byX!, clientY: 300 + byY! }])
        },
        [x, y],
      )
  await swipe(-20, 0)
  await swipe(-80, 120)
  await expect(viewer(page)).toHaveAccessibleName('Made up album, 1 of 3')
  await swipe(-80, 10)
  await expect(viewer(page)).toHaveAccessibleName('Made up album, 2 of 3')
  await swipe(80, 0)
  await expect(viewer(page)).toHaveAccessibleName('Made up album, 1 of 3')
})

test('an unknown or unpublished album answers 404 the first time', async ({ page, request }) => {
  expect((await page.goto('/gallery/no-such-thing'))?.status()).toBe(404)
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.locator('meta[name=robots]').first()).toHaveAttribute('content', 'noindex')
  expect((await request.get('/gallery/draft-album')).status()).toBe(404)
})
