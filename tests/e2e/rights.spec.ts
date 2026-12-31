import { roleRights, type Right } from '../../src/lib/auth/rights'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { openSession, setUpApp } from '../support/sessions'
import { sql } from '../support/sql'

test.afterAll(removePeople)

const always = ['Overview', 'Media', 'Settings']
/** The names in the menu, and every address of that part without a number in it. */
const parts: Record<Right | 'admin', { menu: string[]; pages: string[] }> = {
  write: {
    menu: ['Guides', 'Blog'],
    pages: ['guides', 'guides/new', 'blog', 'blog/new'],
  },
  publish: {
    menu: ['Guides', 'Blog', 'To review'],
    pages: ['guides', 'guides/new', 'blog', 'blog/new', 'review'],
  },
  events: {
    menu: ['Events', 'Registrations'],
    pages: ['events', 'events/new', 'albums', 'registrations'],
  },
  scores: { menu: ['Dristi'], pages: ['dristi'] },
  pages: {
    menu: ['Team', 'Pages and links', 'Notices'],
    pages: [
      'team',
      'team/new',
      'pages',
      'pages/new',
      'pages/links',
      'pages/addresses',
      'notices',
      'notices/new',
      'notices/strip',
    ],
  },
  inbox: { menu: ['Inbox'], pages: ['inbox', 'inbox/messages', 'inbox/joining'] },
  certificates: { menu: ['Certificates'], pages: ['certificates', 'certificates/new'] },
  contacts: {
    menu: ['Contacts'],
    pages: ['contacts', 'contacts/import', 'contacts/invite'],
  },
  admin: { menu: [], pages: ['people', 'activity', 'certificates/signatures'] },
}
const everyPage = [...new Set(Object.values(parts).flatMap(({ pages }) => pages))]

for (const right of roleRights.admin) {
  test(`@db the tick "${right}" alone opens its pages and its part of the menu, nothing else`, async ({
    page,
    context,
  }) => {
    const person = await makePerson('maintainer')
    sql(`update public.staff_accounts set rights = '{${right}}' where user_id = '${person.id}'`)
    await openSession(context, person, true)
    await page.goto('/dashboard')
    const menu = page.getByRole('navigation', { name: 'Dashboard' })
    await expect(menu.getByRole('link')).toHaveCount(always.length + parts[right].menu.length)
    for (const name of [...always, ...parts[right].menu]) {
      await expect(menu.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible()
    }
    if (right !== 'events') {
      const box = page.getByRole('region', { name: 'Your part' })
      await expect(box.getByRole('link', { name: parts[right].menu[0] })).toBeVisible()
    }
    for (const address of everyPage) {
      const answer = await (await context.request.get(`/dashboard/${address}`)).text()
      expect(answer, address).not.toContain('login?next')
      expect(!answer.includes('Not part of your role'), address).toBe(
        parts[right].pages.includes(address),
      )
    }
    for (const address of parts[right].pages) {
      await page.goto(`/dashboard/${address}`)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText('This did not load')).toHaveCount(0)
    }
    if (right === 'pages') {
      await page.goto('/dashboard/pages/links')
      await expect(page.getByRole('heading', { name: 'Links and switches' })).toBeVisible()
      await expect(page.getByRole('heading', { name: 'Switches', exact: true })).toHaveCount(0)
      await expect(page.getByRole('switch')).toHaveCount(0)
    }
  })
}

test('@db who sees names of students sets the app up first, and then lands on the page they wanted', async ({
  page,
  context,
}) => {
  const person = await makePerson('maintainer')
  await openSession(context, person)
  for (const address of ['/dashboard', '/dashboard/events', '/dashboard/dristi']) {
    await page.goto(address)
    await expect(page.getByRole('heading', { name: 'Set up the second step' })).toBeVisible()
    await expect(page.getByText('names and emails of students')).toBeVisible()
  }
  await setUpApp(page, person)
  await expect(page).toHaveURL('/dashboard/dristi')
  await page.goto('/dashboard/events')
  await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible()
})

test('@db a tick that is taken away closes the page in a session that is open', async ({
  page,
  context,
}) => {
  const person = await makePerson('maintainer')
  await openSession(context, person, true)
  await page.goto('/dashboard/events')
  await expect(page.getByRole('heading', { level: 1, name: 'Events' })).toBeVisible()
  sql(`update public.staff_accounts set rights = '{scores}' where user_id = '${person.id}'`)
  await page.reload()
  await expect(page).toHaveURL(/\/login/)
})
