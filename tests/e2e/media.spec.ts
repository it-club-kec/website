import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { removeFiles, removePictures } from '../support/media'
import { asFile, phonePhoto } from '../support/pictures'
import { openSession } from '../support/sessions'
import { sql, tag } from '../support/sql'

// The recorder reads the picture before the upload by itself, which our policy does not allow.
test.use({ trace: 'off' })

const run = tag()
test.afterAll(async () => {
  sql(`delete from public.posts where slug like '%-${run}'`)
  await removePictures(run)
  removePeople()
})

const photo = async () => {
  const file = asFile(await phonePhoto(`#${tag().slice(0, 6)}`))
  return { name: file.name, mimeType: file.type, buffer: Buffer.from(await file.arrayBuffer()) }
}
async function upload(page: Page, alt: string) {
  await page.getByLabel(/Drop a picture/).setInputFiles(await photo())
  await page.getByLabel('What does it show?').fill(alt)
  await page.getByRole('button', { name: 'Upload' }).click()
  await expect(page.getByRole('button', { name: alt })).toBeVisible()
}
const noOverflow = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  ).toBeLessThanOrEqual(0)

test('@db a writer uploads, describes, deletes and restores a picture', async ({
  page,
  context,
}) => {
  const alt = `Six people build a robot -${run}`
  const writer = await makePerson('writer')
  await openSession(context, writer)
  await page.goto('/dashboard/media')
  await page.getByLabel(/Drop a picture/).setInputFiles({
    name: 'photo.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('<!doctype html><script>alert(1)</script>'),
  })
  await page.getByLabel('What does it show?').fill(alt)
  await page.getByRole('button', { name: 'Upload' }).click()
  await expect(page.getByText('We cannot open this picture')).toBeVisible()
  await upload(page, alt)
  await expect(page.getByLabel('What does it show?')).toHaveCount(0)

  const id = sql(`select id from public.media where alt = '${alt}'`)
  sql(`insert into public.posts (kind, slug, title, author, cover_id)
    values ('guide', 'robots-${run}', 'Build a robot', '${writer.id}', ${id})`)
  await page.getByRole('button', { name: alt }).focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Picture' })
  await expect(dialog.getByText('Build a robot')).toBeVisible()
  await dialog.getByLabel('What does it show?').fill(`Seven people -${run}`)
  await dialog.getByRole('button', { name: 'Save the description' }).click()
  await expect(dialog).toBeHidden()
  const card = page.getByRole('button', { name: `Seven people -${run}` })
  await expect(card).toBeFocused()

  await card.click()
  await dialog.getByRole('button', { name: 'Move to trash' }).click()
  await expect(card).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card).toBeVisible()
  await card.click()
  await dialog.getByRole('button', { name: 'Move to trash' }).click()
  await expect(card).toHaveCount(0)

  await page.getByRole('link', { name: 'Trash' }).click()
  await expect(page).toHaveURL(/show=trash/)
  await card.click()
  await dialog.getByRole('button', { name: 'Bring back' }).click()
  await expect(card).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'The trash is empty' })).toBeVisible()

  sql(`update public.media set deleted_at = now() where id = ${id}`)
  await page.reload()
  await card.click()
  await dialog.getByRole('button', { name: 'Delete now' }).click()
  const path = sql(`select path from public.media where id = ${id}`)
  await dialog.getByRole('button', { name: 'Delete for good' }).click()
  await expect(card).toHaveCount(0)
  expect(sql(`select count(*) from public.media where id = ${id}`)).toBe('0')
  await removeFiles(id, { bucket: 'site', path })
})

test('@db others only look, an admin may change it, and the search finds it', async ({
  browser,
}) => {
  const alt = `A quiet lab -${run}`
  const open = async (role: 'writer' | 'maintainer' | 'admin') => {
    const context = await browser.newContext()
    await openSession(context, await makePerson(role), role !== 'writer')
    const page = await context.newPage()
    await page.goto('/dashboard/media')
    return page
  }
  const writer = await open('writer')
  await upload(writer, alt)
  const maintainer = await open('maintainer')
  await maintainer.getByLabel('Search in the descriptions').fill(`QUIET lab -${run}`)
  await maintainer.keyboard.press('Enter')
  await expect(maintainer).toHaveURL(/q=QUIET/)
  await maintainer.getByRole('button', { name: alt }).click()
  const looking = maintainer.getByRole('dialog', { name: 'Picture' })
  await expect(looking.getByText('It is not used anywhere')).toBeVisible()
  await expect(looking.getByRole('button', { name: 'Move to trash' })).toHaveCount(0)
  await expect(looking.getByRole('textbox')).toHaveCount(0)
  const admin = await open('admin')
  await admin.getByRole('button', { name: alt }).click()
  await admin.getByRole('button', { name: 'Move to trash' }).click()
  await expect(admin.getByRole('button', { name: alt })).toHaveCount(0)
  await Promise.all([writer, maintainer, admin].map((page) => page.context().close()))
})

test('@db the page is clean in both themes, on a small screen and with large text', async ({
  page,
  context,
}) => {
  await openSession(context, await makePerson('writer'))
  await page.goto('/dashboard/media')
  await upload(page, `Longwordwithoutanyspaceinsideitatall -${run}`)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.getByRole('button', { name: /Longword/ }).click()
    await expect(page.getByRole('button', { name: 'Move to trash' })).toBeVisible()
    await page.waitForFunction(() => document.getAnimations().length === 0)
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
    await page.keyboard.press('Escape')
  }
  await page.setViewportSize({ width: 320, height: 640 })
  await noOverflow(page)
  await page.setViewportSize({ width: 640, height: 640 })
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  await noOverflow(page)
})
