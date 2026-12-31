import { createHmac } from 'node:crypto'
import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import {
  checkIn,
  makeFinished,
  makeSigner,
  removeGroups,
  removeSignatures,
} from '../support/certificates'
import {
  address,
  giveBackQuota,
  makeEvent,
  makePlace,
  mine,
  removeMine,
} from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'

test.describe.configure({ mode: 'serial' })
let testsSent = 0
test.afterAll(() => {
  giveBackQuota(testsSent, testsSent)
  removeGroups()
  removeSignatures()
  removeMine()
  removePeople()
})

const toast = (page: Page, words: string) => page.getByRole('status').filter({ hasText: words })
const field = (page: Page, name: string) => page.getByLabel(name, { exact: true })
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true })

function certificateCode(id: string, version: number) {
  const code = createHmac('sha256', process.env.LINK_SECRET ?? '')
    .update(`certificate\n${id}\n${version}`)
    .digest('base64url')
  return `id=${id}&version=${version}&code=${code}`
}

/** For a look at the pages next to Figma: SHOTS=folder. */
async function shot(page: Page, name: string) {
  const folder = process.env.SHOTS
  if (!folder) return
  const size = page.viewportSize()
  for (const [width, height] of [
    [1440, 900],
    [768, 1024],
    [390, 844],
    [320, 700],
  ] as const) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(150)
    await page.screenshot({ path: `${folder}/${name}-${width}.png`, fullPage: true })
  }
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.waitForTimeout(300)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.screenshot({ path: `${folder}/${name}-dark.png`, fullPage: true })
  await page.emulateMedia({ colorScheme: 'light' })
  if (size) await page.setViewportSize(size)
}

async function check(page: Page, name: string) {
  // A button that was just switched on is still changing its color.
  await page.waitForTimeout(300)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map(({ id, nodes }) => [id, nodes[0]?.html])).toEqual([])
  const over = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(over).toBeLessThanOrEqual(0)
  await shot(page, name)
}

test('@db certificates: from an event over a file to a test that looks right', async ({ page }) => {
  test.setTimeout(120_000)
  const past = { starts_at: `now() - interval '3 days'`, ends_at: `now() - interval '70 hours'` }
  const { id } = makeEvent({ set: { ...past, title: `'Python ${mine}'`, kind: `'workshop'` } })
  for (const name of ['Asha Example', 'सीता उदाहरण']) checkIn(makePlace(id, { name }).id)
  await openSession(page.context(), await makePerson('admin'), true)

  makeSigner()

  await page.goto('/dashboard/certificates')
  await expect(heading(page, 'Still without certificates')).toBeVisible()
  await check(page, 'list-open')
  await page.getByRole('link', { name: `Make certificates for Python ${mine}` }).click()

  await page.getByText('Any other topic').click()
  const filter = page.getByRole('group', { name: 'Show designs for' })
  await filter.getByRole('button', { name: 'Open source' }).click()
  await expect(page.getByRole('radio', { name: 'Contributor' })).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Ticket' })).toBeHidden()
  await filter.getByRole('button', { name: 'All' }).click()
  await check(page, 'design')
  await page.getByRole('button', { name: 'Next: details' }).click()

  await expect(field(page, 'Event')).toHaveValue(String(id))
  await expect(field(page, 'Length')).toHaveValue('2 hours')
  await expect(field(page, 'Sentence')).toHaveValue(/^for finishing this workshop/)
  await page.getByRole('checkbox', { name: `Sample Signer, Sample ${mine}` }).check()
  const paper = page.getByAltText('The certificate with what you wrote')
  const before = await paper.getAttribute('src')
  await field(page, 'Sentence').fill('for finishing a workshop in one afternoon.')
  await expect(paper).not.toHaveAttribute('src', before ?? '')
  await check(page, 'details')
  await page.getByRole('button', { name: 'Next: people' }).click()

  await expect(heading(page, 'Nobody yet')).toBeVisible()
  await page.getByRole('button', { name: 'Add everybody who came' }).click()
  await expect(heading(page, '2 people')).toBeVisible()
  await expect(page.getByRole('row').filter({ hasText: 'सीता उदाहरण' })).toContainText('WS')
  await check(page, 'people-came')

  await page.getByText('Upload a list').click()
  const twice = address()
  const rows = [
    'Full name,Email address,Class',
    `Bina Example,${twice},BCT 1`,
    `Bina Example,${twice},BCT 1`,
    `Chandra Example,chandra at example,BCT 2`,
    `Deepa Example,,BCT 2`,
  ]
  await page.locator('input[type=file]').setInputFiles({
    name: 'people.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(rows.join('\r\n')),
  })
  await expect(heading(page, 'We found 3 people')).toBeVisible()
  await expect(page.getByText('1 row needs a look')).toBeVisible()
  await expect(
    page.getByText('1 person was in the list twice, so we kept the first.'),
  ).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add 3 people' })).toBeDisabled()
  await check(page, 'people-file')
  await field(page, 'Email in row 4').fill(address())
  await expect(page.getByText('Every row is right now')).toBeVisible()
  await page.getByRole('button', { name: 'Add 3 people' }).click()
  await expect(toast(page, '3 people added')).toBeVisible()
  await expect(heading(page, '5 people')).toBeVisible()
  await expect(page.getByText('1 email is missing')).toBeVisible()

  await page.getByRole('button', { name: 'Add email for Deepa Example' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByAltText('The certificate of Deepa Example')).toBeVisible()
  await dialog.getByLabel('Email').fill(address())
  await shot(page, 'people-dialog')
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(page.getByText('1 email is missing')).toHaveCount(0)

  await page.getByRole('link', { name: 'Next: check and send' }).click()
  await expect(heading(page, 'Test it first')).toBeVisible()
  const right = page.getByLabel('The test looks right. Everybody can get theirs.')
  await expect(right).toBeDisabled()
  await field(page, 'Send the test to').fill(`${address('one')}, ${address('two')}`)
  await page.getByRole('button', { name: 'Send the test' }).click()
  testsSent += 2
  await expect(page.getByText('Sent to 2 addresses.')).toBeVisible()
  const approve = page.getByRole('button', { name: 'Approve and send' })
  await expect(approve).toBeDisabled()
  await right.check()
  await expect(approve).toBeEnabled()
  await check(page, 'check')

  await field(page, 'Subject').fill('Another subject')
  await expect(page.getByText('The words changed. Send a new test.')).toBeVisible()
  await expect(right).not.toBeChecked()
  await expect(approve).toBeDisabled()

  const year = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).getFullYear()
  await page.goto(`/dashboard/certificates?year=${year}`)
  await expect(page.getByRole('link', { name: `Python ${mine}` })).toBeVisible()
  await check(page, 'list')
  await page.getByRole('searchbox').fill('bina')
  await page.getByRole('searchbox').press('Enter')
  await expect(
    page.getByRole('row').filter({ hasText: 'Bina Example' }).filter({ hasText: mine }),
  ).toBeVisible()
  await check(page, 'search')

  await page.goto(`/dashboard/events/${id}`)
  const parts = page.getByRole('navigation', { name: 'Parts of this event' })
  await parts.getByRole('link', { name: 'Certificates' }).click()
  await expect(page.getByRole('heading', { name: 'Took part' })).toBeVisible()
  await check(page, 'event')
})

test('@db an approval asks for the password, and this address prints nothing', async ({ page }) => {
  const admin = await makePerson('admin')
  await openSession(page.context(), admin, true)
  const signer = makeSigner()
  const group = Number(
    sql(`insert into public.certificate_batches (kind, event_title, event_date, template, id_prefix, sentence, subject, message, signature_ids)
    values ('other', 'Quiz ${mine}', '2026-12-20', 'workshop', 'WS26', 'for the quiz.', 'Your certificate', 'Well done.', '{${signer}}') returning id`),
  )
  sql(`insert into public.certificates (batch_id, person_name, email) values (${group}, 'Asha Example', '${address()}');
    update public.certificate_batches set tested_version = version, accepted_version = version where id = ${group}`)
  await page.goto(`/dashboard/certificates/${group}/check`)
  await page.getByRole('button', { name: 'Approve and send' }).click()
  const dialog = page.getByRole('dialog', { name: 'Use 1 signature?' })
  await expect(dialog.getByText('Sample Signer')).toBeVisible()
  await check(page, 'approve')
  await dialog.getByLabel('Your password', { exact: true }).fill(admin.password)
  await dialog.getByRole('button', { name: 'Approve and send' }).click()
  await expect(dialog.getByText('This website has no public address yet')).toBeVisible()
})

test('@db the signatures stay hidden', async ({ page }) => {
  await openSession(page.context(), await makePerson('admin'), true)
  makeSigner('Sample Person')
  await page.goto('/dashboard/certificates/signatures')
  const card = page.getByRole('listitem').filter({ hasText: 'Sample Person' }).first()
  await expect(card.getByText('Hidden')).toBeVisible()
  await expect(card.locator('img')).toHaveCount(0)
  await check(page, 'signatures')
  await page.getByRole('button', { name: 'Add a signature' }).click()
  const dialog = page.getByRole('dialog', { name: 'Add a signature' })
  await dialog.getByRole('button', { name: 'Save' }).click()
  await expect(dialog.getByText('Fill this in.').first()).toBeVisible()
  await check(page, 'signature-add')
})

test('@db one group: problems, by hand, one certificate, and the public check', async ({
  page,
}) => {
  test.setTimeout(120_000)
  const admin = await makePerson('admin')
  await openSession(page.context(), admin, true)
  const past = { starts_at: `now() - interval '3 days'`, ends_at: `now() - interval '70 hours'` }
  const event = makeEvent({ set: { ...past, title: `'Python ${mine}'`, state: `'published'` } })
  const { group, made } = await makeFinished(admin.id, event.id, [
    { name: 'Asha Example', news: 'delivered' },
    { name: 'Bina Example', news: 'no_address' },
    { name: 'Chandra Example', news: 'mailbox_full' },
    { name: 'सीता उदाहरण' },
  ])
  await page.goto(`/dashboard/certificates/${group}`)
  await expect(page.getByText('2 certificates did not arrive')).toBeVisible()
  await expect(page.getByText('This address does not exist.')).toBeVisible()
  await check(page, 'group')
  await page.getByRole('link', { name: 'Problems 2' }).click()
  await expect(page.getByRole('row').filter({ hasText: 'Asha Example' })).toHaveCount(0)

  // A new address: the row leaves, and the focus stays in the list.
  const bina = page.getByRole('listitem').filter({ hasText: 'Bina Example' })
  await bina.getByRole('textbox').fill(address('new'))
  await bina.getByRole('button', { name: 'Send again' }).click()
  await expect(toast(page, 'On its way to Bina Example')).toBeVisible()
  await expect(page.getByText('1 certificate did not arrive')).toBeVisible()
  expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('DIV')
  await expect(page.getByText('1 sent, 1 on the way')).toBeVisible()
  await check(page, 'group-waiting')

  await page.getByRole('link', { name: 'One by one, by hand' }).first().click()
  await expect(page.getByRole('link', { name: 'Open in Gmail' })).toHaveCount(0)
  await check(page, 'by-hand-locked')
  await field(page, 'Your password').fill(admin.password)
  await page.getByRole('button', { name: 'Go on' }).click()
  await expect(heading(page, '3 to send')).toBeVisible()
  await check(page, 'by-hand')
  const chandra = page.getByRole('listitem').filter({ hasText: 'Chandra Example' })
  const gmail = new URL(
    (await chandra.getByRole('link', { name: 'Open in Gmail' }).getAttribute('href')) ?? '',
  )
  expect(gmail.host).toBe('mail.google.com')
  expect(gmail.searchParams.get('body')).toContain('Well done, Chandra Example.')
  const outlook = new URL(
    (await chandra.getByRole('link', { name: 'Open in Outlook' }).getAttribute('href')) ?? '',
  )
  expect(outlook.host).toBe('outlook.office.com')
  expect(outlook.search).not.toContain('+')
  expect(outlook.searchParams.get('to')).toBe(gmail.searchParams.get('to'))
  expect(outlook.searchParams.get('subject')).toBe(gmail.searchParams.get('su'))
  expect(outlook.searchParams.get('body')).toBe(gmail.searchParams.get('body'))
  const download = page.waitForEvent('download')
  await chandra.getByRole('link', { name: 'Draft with the PDF' }).click()
  expect((await download).suggestedFilename()).toMatch(/^Chandra Example - WS26-.*\.eml$/)
  await chandra.getByRole('button', { name: 'I sent it' }).click()
  await expect(heading(page, '2 to send')).toBeFocused()

  // The private page in the email of this person, in a browser that is not logged in.
  const [asha] = made
  const visitor = await page.context().browser()!.newContext()
  const open = await visitor.newPage()
  await open.goto(`/certificates/mine#${certificateCode(asha!.number, 1)}`)
  await expect(heading(open, 'This one is yours')).toBeVisible()
  await check(open, 'mine')
  const pdf = open.waitForEvent('download')
  await open.getByRole('button', { name: 'Download the PDF' }).click()
  expect((await pdf).suggestedFilename()).toBe(`certificate-${asha!.number}.pdf`)
  await open.goto(`/certificates/mine#id=${asha!.number}&version=1&code=wrong`)
  await expect(heading(open, 'We cannot show your certificate')).toBeVisible()

  // The public check: the link on the paper, then typed by hand.
  await open.goto(`/certificates#${asha!.number}`)
  await expect(heading(open, 'Asha Example')).toBeVisible()
  await expect(open.getByRole('link', { name: 'See the event' })).toHaveAttribute(
    'href',
    `/events/${event.slug}`,
  )
  await expect(open.locator('main')).not.toContainText('example.test')
  await check(open, 'check-real')
  await field(open, 'Certificate number').fill('hello')
  await open.keyboard.press('Enter')
  await expect(open.getByText('It looks like WS27-7K4M-Q9.')).toBeVisible()

  await page.goto(`/dashboard/certificates/${group}/${asha!.id}`)
  await expect(page.getByText('Approved by')).toBeVisible()
  await check(page, 'one')
  await page.getByRole('button', { name: 'Cancel certificate' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Cancel certificate' }).click()
  await expect(toast(page, 'Cancelled')).toBeVisible()

  await field(open, 'Certificate number').fill(asha!.number.toLowerCase())
  await open.keyboard.press('Enter')
  await expect(heading(open, 'Not valid')).toBeVisible()
  await check(open, 'check-not-valid')
  await visitor.close()
})
