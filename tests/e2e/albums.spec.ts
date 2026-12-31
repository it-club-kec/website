import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { removeAlbums } from '../support/albums'
import { expect, test } from '../support/browser'
import { removePictures } from '../support/media'
import { asFile, pixels } from '../support/pictures'
import { makeEvent, mine, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

// The recorder reads the pictures by itself, which our policy does not allow.
test.use({ trace: 'off' })

const run = tag()
test.afterAll(async () => {
  await removeAlbums(mine)
  await removeAlbums(run)
  removeMine()
  removePeople()
})

const toast = (page: Page, words: string) => page.getByRole('status').filter({ hasText: words })
const photos = (page: Page) => page.getByRole('list', { name: 'Photos in this album' })
const more = (page: Page, number: number) =>
  page.getByRole('button', { name: `More for photo ${number}` })
const agreed = (page: Page) => page.getByLabel('People in the photos are fine with it')
const files = (count: number) =>
  Promise.all(
    Array.from({ length: count }, async (_, n) => {
      const file = asFile(
        await pixels(120, 90, `#${tag().slice(0, 6)}`)
          .jpeg()
          .toBuffer(),
      )
      return {
        name: `${n}.jpg`,
        mimeType: file.type,
        buffer: Buffer.from(await file.arrayBuffer()),
      }
    }),
  )
async function open(page: Page, path: string, role: 'maintainer' | 'writer' = 'maintainer') {
  await openSession(page.context(), await makePerson(role), role === 'maintainer')
  await page.goto(path)
}

test('@db photos of an event: upload, confirm, publish, order, take one down', async ({
  page,
  browser,
}) => {
  const { id, slug } = makeEvent()
  await open(page, `/dashboard/events/${id}`)
  await page.getByRole('link', { name: 'Photos', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'No photos yet' })).toBeVisible()
  expect(sql(`select count(*) from public.albums where event_id = ${id}`)).toBe('0')
  const text = { name: 'notes.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') }
  await page.getByLabel(/Drop all the photos/).setInputFiles([...(await files(3)), text])
  await expect(toast(page, '3 photos are in the album')).toBeVisible()
  await expect(page.getByText('notes.jpg: We cannot open this file.')).toBeVisible()
  await expect(photos(page).getByRole('img')).toHaveCount(3)

  await page.getByRole('switch', { name: 'Show in the gallery' }).check()
  const publish = page.getByRole('button', { name: 'Publish' })
  await publish.click()
  await expect(page.getByText('Ask the people in the photos first.')).toBeVisible()
  await expect(agreed(page)).toBeFocused()
  await agreed(page).check()
  await publish.click()
  await expect(toast(page, 'Published.')).toBeVisible()

  const context = await browser.newContext()
  const visitor = await context.newPage()
  const seen = visitor.getByRole('main').getByRole('button', { name: /^Photo \d+$/ })
  await visitor.goto(`/gallery/${slug}`)
  await expect(seen).toHaveCount(3)

  const third = await photos(page).getByRole('img').nth(2).getAttribute('src')
  await more(page, 3).press('Enter')
  await page.getByRole('menuitem', { name: 'Make it the cover' }).press('Enter')
  await expect(photos(page).getByRole('img').first()).toHaveAttribute('src', third!)
  await expect(more(page, 1)).toBeFocused()

  await page.getByLabel(/Drop all the photos/).setInputFiles(await files(1))
  await expect(page.getByText('1 new photo is hidden')).toBeVisible()
  await expect(agreed(page)).not.toBeChecked()
  await visitor.reload()
  await expect(seen).toHaveCount(3)

  await more(page, 1).click()
  await page.getByRole('menuitem', { name: 'Take it down' }).click()
  const sure = page.getByRole('dialog', { name: 'Take down photo 1?' })
  await sure.getByRole('button', { name: 'Take it down' }).click()
  await expect(toast(page, 'The photo is gone')).toBeVisible()
  await expect(photos(page).getByRole('img')).toHaveCount(3)
  await visitor.reload()
  await expect(seen).toHaveCount(2)
  expect(await visitor.content()).not.toContain(third!.replace('-small.webp', ''))
  await context.close()
})

test('@db an album without an event is made, thrown away and brought back', async ({ page }) => {
  await open(page, '/dashboard')
  await page.locator('a[href="/dashboard/media"]').filter({ visible: true }).first().click()
  await page.getByRole('navigation', { name: 'Parts of Media' }).getByText('Albums').click()
  await page.getByRole('button', { name: 'New album' }).click()
  await page.getByLabel('Name', { exact: true }).fill(`Made up day ${run}`)
  await page.getByLabel('Day', { exact: true }).fill('2026-01-02')
  await page.getByRole('button', { name: 'Make the album' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `Made up day ${run}` })).toBeVisible()
  await page.getByLabel('One sentence').fill('A made up day.')
  await page.getByRole('button', { name: 'Save' }).click()
  await expect(toast(page, 'Saved')).toBeVisible()
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await page.getByRole('menuitem', { name: 'Move to trash' }).click()
  const sure = page.getByRole('dialog', { name: 'Move this album to the trash?' })
  await sure.getByRole('button', { name: 'Move to trash' }).click()
  await expect(page).toHaveURL('/dashboard/albums')
  await page.getByRole('link', { name: 'Trash' }).click()
  await page.getByRole('button', { name: `Bring back Made up day ${run}` }).click()
  await expect(toast(page, 'The album is back as a draft')).toBeVisible()
  expect(sql(`select state, summary from public.albums where title = 'Made up day ${run}'`)).toBe(
    'draft|A made up day.',
  )
})

test('@db the pages are closed for a writer, clean, and fit at 320 px', async ({
  page,
  browser,
}) => {
  test.slow()
  const { id } = makeEvent()
  await open(page, `/dashboard/events/${id}/photos`)
  await page.getByLabel(/Drop all the photos/).setInputFiles(await files(6))
  // The first five make the album, and the upload goes on.
  await expect(photos(page).getByRole('img')).toHaveCount(6)
  const width = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
  for (const path of [`/dashboard/events/${id}/photos`, '/dashboard/albums']) {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    for (const colorScheme of ['light', 'dark'] as const) {
      await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
      await page.waitForFunction(() => document.getAnimations().length === 0)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    }
    await page.setViewportSize({ width: 320, height: 640 })
    expect(await width(), path).toBeLessThanOrEqual(0)
    await page.addStyleTag({ content: 'html { font-size: 200% }' })
    expect(await width(), `${path}, large text`).toBeLessThanOrEqual(0)
  }
  const writer = await (await browser.newContext()).newPage()
  for (const path of [`/dashboard/events/${id}/photos`, '/dashboard/albums']) {
    await open(writer, path, 'writer')
    await expect(writer.getByRole('heading', { name: 'No photos yet' })).toHaveCount(0)
    await expect(writer.getByLabel(/Drop all the photos/)).toHaveCount(0)
    await expect(writer.getByRole('button', { name: 'New album' })).toHaveCount(0)
  }
  await writer.context().close()
})

test('@db the photos on Home are chosen from albums or uploaded, and fit at 320 px', async ({
  page,
}) => {
  const { id } = makeEvent()
  await open(page, `/dashboard/events/${id}/photos`)
  await page.getByLabel(/Drop all the photos/).setInputFiles(await files(1))
  await expect(toast(page, 'photo is in the album')).toBeVisible()
  await agreed(page).check()
  await page.getByRole('switch', { name: 'Show in the gallery' }).check()
  await page.getByRole('button', { name: 'Publish' }).click()
  await expect(toast(page, 'Published.')).toBeVisible()
  try {
    await page.goto('/dashboard/media/home')
    const small = page.getByRole('listitem').filter({ hasText: 'Small photo, top' })
    await small.getByRole('button', { name: 'Choose a photo' }).click()
    const dialog = page.getByRole('dialog', { name: 'Choose a picture' })
    await dialog.getByRole('tab', { name: 'Albums' }).click()
    await dialog.getByRole('button', { name: 'Made up event' }).first().click()
    await expect(small.getByText('Chosen')).toBeVisible()

    const large = page.getByRole('listitem').filter({ hasText: 'Large photo' })
    await large.getByRole('button', { name: 'Choose a photo' }).click()
    await dialog.getByLabel(/Drop a picture/).setInputFiles(await files(1))
    await dialog.getByLabel('What does it show?').fill(`A made up day ${run}`)
    await dialog.getByRole('button', { name: 'Upload' }).click()
    await expect(large.getByRole('img', { name: `A made up day ${run}` })).toBeVisible()
    await page.getByRole('button', { name: 'Save' }).click()
    await expect(toast(page, 'Home shows these photos now')).toBeVisible()
    expect(
      sql('select string_agg(place::text, $$,$$ order by place) from public.home_photos'),
    ).toBe('1,2')

    await page.setViewportSize({ width: 320, height: 700 })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    await expect(async () => {
      await page.goto('/')
      await expect(page.getByRole('img', { name: `A made up day ${run}` })).toBeAttached({
        timeout: 1000,
      })
    }).toPass({ timeout: 15_000 })
    await page.goto('/dashboard/media/home')
    await large.getByRole('button', { name: 'Use the latest' }).click()
    await expect(large.getByText('Automatic')).toBeVisible()
  } finally {
    sql('delete from public.home_photos')
    await removePictures(run)
  }
})
