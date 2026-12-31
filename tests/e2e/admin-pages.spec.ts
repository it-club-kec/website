import AxeBuilder from '@axe-core/playwright'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { mine, removeMine } from '../support/registrations'
import { openSession } from '../support/sessions'
import { sql } from '../support/sql'

/** Every page of the dashboard that only admins may open, with something in it to look at. */
const secret = `secret@${mine}.example.test`
const addresses = [
  '/dashboard/inbox',
  '/dashboard/inbox/messages',
  '/dashboard/inbox/joining',
  '/dashboard/team',
  '/dashboard/team/new',
  '/dashboard/team/1',
  '/dashboard/team/order/26-27',
  '/dashboard/activity',
  '/dashboard/notices',
  '/dashboard/notices/new',
  '/dashboard/notices/strip',
  '/dashboard/pages',
  '/dashboard/pages/new',
  '/dashboard/pages/addresses',
  '/dashboard/pages/links',
]

test.beforeAll(() => {
  sql(`insert into public.join_requests (name, email, semester, interests, message)
      values ('Test Person', '${secret}', 2, '{code}', 'I like to build things.');
    insert into public.join_requests (name, email, state, reply, decided_at)
      values ('Test Person', 'old-${secret}', 'accepted', 'Welcome', now());
    insert into public.join_waiting_list (email) values ('${secret}');
    insert into public.messages (request_id, name, email, about, body)
      values (gen_random_uuid(), 'Test Person', '${secret}', 'question', 'When is the next event?')`)
})
test.afterAll(() => {
  removeMine()
  removePeople()
})

test('@db the pages of the admins stay closed for everybody else', async ({ browser }) => {
  const visitors = [
    { who: null, shows: 'Log in' },
    { who: await makePerson('admin', 'disabled'), shows: 'Account switched off' },
    { who: await makePerson('admin'), shows: 'Set up the second step' },
    { who: await makePerson('writer'), shows: 'Not part of your role' },
    { who: await makePerson('maintainer'), shows: 'Not part of your role' },
  ]
  for (const { who, shows } of visitors) {
    const context = await browser.newContext()
    if (who) await openSession(context, who, shows !== 'Set up the second step')
    const page = await context.newPage()
    for (const address of addresses) {
      const answer = await page.goto(address)
      const heading = page.getByRole('heading', { level: 1, name: shows })
      await expect(heading, `${address} for ${shows}`).toBeVisible()
      expect(answer?.headers()['cache-control']).toContain('no-store')
      expect(await page.content()).not.toContain(secret)
    }
    await context.close()
  }
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`@db they have no accessibility problems in the ${colorScheme} theme`, async ({
    page,
    context,
  }) => {
    await openSession(context, await makePerson('admin'), true)
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    for (const address of addresses) {
      await page.goto(address)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations, address).toEqual([])
    }
  })
}

test('@db they fit on a 320 px screen, also with text at 200%', async ({ page, context }) => {
  await openSession(context, await makePerson('admin'), true)
  await page.setViewportSize({ width: 320, height: 640 })
  const tooWide = () =>
    page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  for (const address of addresses) {
    await page.goto(address)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await tooWide(), address).toBeLessThanOrEqual(0)
    await page.addStyleTag({ content: 'html { font-size: 32px }' })
    expect(await tooWide(), `${address} with large text`).toBeLessThanOrEqual(0)
  }
})
