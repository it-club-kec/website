import AxeBuilder from '@axe-core/playwright'
import type { Browser, Page } from '@playwright/test'
import { createHmac } from 'node:crypto'
import { existsSync } from 'node:fs'
import { loadEnvFile } from 'node:process'
import { makePerson, removePeople } from '../support/accounts'
import { expect, test } from '../support/browser'
import { giveCamera, showCode } from '../support/camera'
import { address, makeEvent, makePlace, removeMine } from '../support/registrations'
import { openSession, setUpApp } from '../support/sessions'
import { sql } from '../support/sql'

test.afterAll(() => {
  removeMine()
  removePeople()
})

// The server under test uses the same made-up key. On GitHub it is in the environment already.
if (existsSync('.env.local')) loadEnvFile('.env.local')

const today = { starts_at: 'now()', ends_at: `now() + interval '3 hours'` }
const ticket = (publicId: string) =>
  createHmac('sha256', process.env.LINK_SECRET ?? '')
    .update(`check-in\n${publicId}\n1`)
    .digest('base64url')
    .slice(0, 22)
const cameTo = (event: number) =>
  Number(
    sql(`select count(*) from public.check_ins c join public.registrations g
      on g.id = c.registration_id where g.event_id = ${event}`),
  )
/** What the browser of this phone holds about check-in. */
const kept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ lists: unknown[]; scans: unknown[] }>((resolve, reject) => {
        const request = indexedDB.open('check-in')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
          const db = request.result
          const read = db.transaction(['lists', 'scans'])
          const [lists, scans] = ['lists', 'scans'].map((name) => read.objectStore(name).getAll())
          read.oncomplete = () => {
            resolve({ lists: lists!.result, scans: scans!.result })
            db.close()
          }
        }
      }),
  )

async function phone(browser: Browser, event: number) {
  const context = await browser.newContext()
  const page = await context.newPage()
  await giveCamera(page)
  await openSession(context, await makePerson('maintainer'), true)
  await page.goto(`/dashboard/events/${event}/check-in`)
  return page
}

test('@db two phones without internet scan the same 50 people, and 50 came', async ({
  browser,
}) => {
  test.setTimeout(150_000)
  const { id } = makeEvent({ set: today })
  const codes = Array.from({ length: 50 }, (_, n) =>
    ticket(makePlace(id, { name: `Guest ${String(n + 1).padStart(2, '0')}` }).publicId),
  )
  const phones = [await phone(browser, id), await phone(browser, id)]
  await Promise.all(
    phones.map(async (page, second) => {
      await expect(page.getByRole('heading', { name: '0 of 50 are here' })).toBeVisible()
      await expect
        .poll(() =>
          page.evaluate(
            async () => (await caches.keys()).length + Number(!!navigator.serviceWorker.controller),
          ),
        )
        .toBe(2)
      await page.getByRole('button', { name: 'Start the camera' }).click()
      await expect(page.getByRole('button', { name: 'Start the camera' })).toHaveCount(0)
      await page.context().setOffline(true)
      for (const [n, code] of (second ? codes.toReversed() : codes).entries()) {
        await showCode(page, code)
        const next = page.getByRole('button', { name: 'Next person' })
        await expect(page.getByRole('heading', { name: / is in$/ })).toBeVisible()
        await expect(page.getByRole('heading', { name: `${n + 1} of 50 are here` })).toBeVisible()
        await next.click()
      }
      await expect(page.getByText('50 check-ins wait on this phone')).toBeVisible()
    }),
  )
  expect(cameTo(id)).toBe(0)

  // The phone closed the page in the meantime.
  await phones[0]!.reload()
  await expect(phones[0]!.getByRole('heading', { name: '50 of 50 are here' })).toBeVisible()
  await expect(phones[0]!.getByText('50 check-ins wait on this phone')).toBeVisible()

  await Promise.all(phones.map((page) => page.context().setOffline(false)))
  for (const page of phones) {
    await expect.poll(async () => (await kept(page)).scans.length, { timeout: 40_000 }).toBe(0)
    await expect(page.getByText('wait on this phone')).toHaveCount(0)
    await expect(page.getByRole('heading', { name: '50 of 50 are here' })).toBeVisible()
  }
  expect(cameTo(id)).toBe(50)
  await Promise.all(phones.map((page) => page.context().close()))
})

test('@db scanning, finding a name, and undo', async ({ page }) => {
  const { id } = makeEvent({ set: today })
  const asha = makePlace(id, { name: 'Asha Example' })
  makePlace(id, { name: 'सीता उदाहरण' })
  const gone = makePlace(id, { name: 'Gone Example', state: 'cancelled' })
  await giveCamera(page)
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/events/${id}`)
  // The link has to load the page from the server, or the browser gives it no camera.
  const [answer] = await Promise.all([
    page.waitForResponse((response) => response.request().isNavigationRequest()),
    page.getByRole('link', { name: 'Check-in' }).click(),
  ])
  expect(answer.headers()['permissions-policy']).toContain('camera=(self)')
  await expect(page.getByRole('heading', { name: '0 of 2 are here' })).toBeVisible()
  expect(await answer.text()).not.toContain('Asha Example')

  const next = page.getByRole('button', { name: 'Next person' })
  await page.getByRole('button', { name: 'Start the camera' }).click()
  await showCode(page, ticket(asha.publicId))
  await expect(page.getByRole('heading', { name: 'Asha Example is in' })).toBeFocused()
  await next.click()
  // The code that is still there says nothing new. It has to go away first.
  await page.waitForTimeout(800)
  await expect(next).toHaveCount(0)
  await showCode(page, '')
  await page.waitForTimeout(1200)
  await showCode(page, ticket(asha.publicId))
  await expect(page.getByRole('heading', { name: 'Asha Example is already here' })).toBeVisible()
  await showCode(page, ticket(gone.publicId))
  await next.click()
  await expect(page.getByRole('heading', { name: 'This code is not on the list' })).toBeVisible()
  await showCode(page, 'https://example.com')
  await next.click()
  await expect(page.getByRole('heading', { name: 'This is not our code' })).toBeVisible()
  await showCode(page, '')
  await next.click()
  await expect.poll(() => cameTo(id)).toBe(1)

  // Someone who signs up at the door is on the list a moment later, without loading the page again.
  const late = makePlace(id, { name: 'Late Example' })
  await showCode(page, ticket(late.publicId))
  await expect(page.getByRole('heading', { name: 'Late Example is in' })).toBeVisible()
  await showCode(page, '')
  await page.getByRole('button', { name: 'Undo', exact: true }).click()
  await expect(page.getByRole('heading', { name: '1 of 3 are here' })).toBeVisible()
  await expect.poll(() => cameTo(id)).toBe(1)

  await page.getByRole('searchbox').fill('सीता')
  await page.getByRole('button', { name: 'Check in सीता उदाहरण' }).click()
  await expect(page.getByRole('heading', { name: 'सीता उदाहरण is in' })).toBeVisible()
  await next.click()
  await expect.poll(() => cameTo(id)).toBe(2)
  await page.getByRole('button', { name: 'Undo सीता उदाहरण' }).click()
  await expect.poll(() => cameTo(id)).toBe(1)
})

test('@db a code at two doors: the second one says so, and its undo leaves the first alone', async ({
  browser,
}) => {
  const { id } = makeEvent({ set: today })
  const asha = makePlace(id, { name: 'Asha Example' })
  makePlace(id, { name: 'Bina Example' })
  const first = await phone(browser, id)
  const second = await phone(browser, id)
  for (const page of [first, second]) {
    await expect(page.getByRole('heading', { name: '0 of 2 are here' })).toBeVisible()
    await page.getByRole('button', { name: 'Start the camera' }).click()
  }
  await showCode(first, ticket(asha.publicId))
  await expect(first.getByRole('heading', { name: 'Asha Example is in' })).toBeVisible()
  await expect.poll(() => cameTo(id)).toBe(1)

  // The second phone has an old list, and its answer takes a while.
  await second.evaluate(() => {
    const send = window.fetch
    const answer = new Promise((done) => addEventListener('answer', done, { once: true }))
    window.fetch = (to, init) => answer.then(() => send(to, init))
  })
  await showCode(second, ticket(asha.publicId))
  await expect(second.getByRole('heading', { name: 'Asha Example is in' })).toBeVisible()
  await expect(second.getByRole('button', { name: 'Undo', exact: true })).toBeVisible()
  await second.evaluate(() => dispatchEvent(new Event('answer')))
  await expect(second.getByRole('heading', { name: 'Asha Example is already here' })).toBeFocused()
  await expect(second.getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0)
  await showCode(second, '')
  await second.getByRole('button', { name: 'Next person' }).click()
  // Safari gives only one of two open pages the focus, so this asks the page itself.
  await expect
    .poll(() => second.evaluate(() => document.activeElement?.textContent))
    .toBe('Point at the QR code')

  // The other way round: pressed before the answer came.
  await first.getByRole('button', { name: 'Check in Bina Example' }).click()
  await expect.poll(() => cameTo(id)).toBe(2)
  await second.context().setOffline(true)
  await second.getByRole('button', { name: 'Check in Bina Example' }).click()
  await second.getByRole('button', { name: 'Undo', exact: true }).click()
  await second.context().setOffline(false)
  await expect.poll(async () => (await kept(second)).scans.length).toBe(0)
  await expect(second.getByRole('heading', { name: '2 of 2 are here' })).toBeVisible()
  expect(cameTo(id)).toBe(2)
  await Promise.all([first, second].map((page) => page.context().close()))
})

test('@db without internet an unknown code of ours is kept, and checked later', async ({
  browser,
}) => {
  const { id } = makeEvent({ set: today })
  makePlace(id, { name: 'Asha Example' })
  const page = await phone(browser, id)
  await expect(page.getByRole('heading', { name: '0 of 1 are here' })).toBeVisible()
  await page.getByRole('button', { name: 'Start the camera' }).click()
  await page.context().setOffline(true)
  const late = makePlace(id, { name: 'Late Example' })
  const elsewhere = makePlace(makeEvent({ set: today }).id)
  const saved = page.getByRole('heading', { name: 'Saved, but not checked yet' })
  const next = page.getByRole('button', { name: 'Next person' })
  for (const { publicId } of [late, elsewhere]) {
    await showCode(page, ticket(publicId))
    await expect(saved).toBeFocused()
    await expect(page.getByText('We check it when you are online.')).toBeVisible()
    if (publicId === late.publicId) await next.click()
  }
  await expect(page.getByText('2 check-ins wait on this phone')).toBeVisible()
  await page.context().setOffline(false)
  await expect(page.getByRole('heading', { name: 'This code is not on the list' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Undo Late Example' })).toBeVisible()
  await expect(page.getByText(/^A check-in at .+: no seat at this event/)).toBeVisible()
  await expect.poll(() => cameTo(id)).toBe(1)
  await page.context().close()
})

test('@db check-ins of an event in the trash are sent from any other page', async ({ browser }) => {
  const events = [makeEvent({ set: today }).id, makeEvent({ set: today }).id]
  const page = await phone(browser, events[0]!)
  // Only what is empty gets through, so each list loads and nothing is saved. Not with `route`:
  // Playwright cannot stop what goes through a service worker in Safari.
  await page.addInitScript(() => {
    const send = window.fetch
    window.fetch = (to, init) =>
      localStorage.getItem('closed') &&
      String(to).endsWith('/check-in/send') &&
      JSON.parse(String(init?.body)).scans.length > 0
        ? Promise.reject(new TypeError('closed'))
        : send(to, init)
  })
  await page.evaluate(() => localStorage.setItem('closed', 'yes'))
  for (const id of events) {
    makePlace(id, { name: 'Asha Example' })
    await page.goto(`/dashboard/events/${id}/check-in`)
    await expect(page.getByRole('heading', { name: '0 of 1 are here' })).toBeVisible()
    await page.getByRole('button', { name: 'Check in Asha Example' }).click()
    await expect(page.getByText('1 check-in waits on this phone')).toBeVisible()
  }
  sql(`update public.events set state = 'draft', deleted_at = now() where id = ${events[0]}`)
  await page.goto('/dashboard')
  await expect(page.getByText('Check-ins wait on this phone. We try again')).toBeVisible()
  await page.evaluate(() => localStorage.removeItem('closed'))
  await page.goto('/dashboard/events')
  await expect(page.getByText('2 check-ins from this phone saved')).toBeVisible()
  expect(events.map(cameTo)).toEqual([1, 1])
  expect((await kept(page)).scans).toEqual([])
  await page.context().close()
})

test('@db the phone keeps names only, and forgets them after the event and after a log-out', async ({
  page,
}) => {
  const { id } = makeEvent({ set: today })
  const { email, publicId } = makePlace(id, { name: 'Asha Example' })
  await openSession(page.context(), await makePerson('maintainer'), true)
  const open = () => page.goto(`/dashboard/events/${id}/check-in`)
  const pages = () => page.evaluate(() => caches.keys())
  await open()
  await expect.poll(async () => (await kept(page)).lists.length).toBe(1)
  await expect.poll(pages).toEqual([`check-in-${id}`])
  const all = JSON.stringify(await kept(page))
  expect(all).toContain('Asha Example')
  for (const secret of [email, publicId, ticket(publicId)]) expect(all).not.toContain(secret)

  // Another page of the dashboard cleans up when the event is over.
  await page.clock.install({ time: Date.now() + 4 * 60 * 60 * 1000 })
  await page.goto('/dashboard')
  await expect.poll(async () => (await kept(page)).lists.length).toBe(0)
  await expect.poll(pages).toEqual([])
  await page.clock.setSystemTime(Date.now())

  await open()
  await expect.poll(async () => (await kept(page)).lists.length).toBe(1)
  await page.context().clearCookies()
  await page.goto('/login')
  await expect.poll(async () => (await kept(page)).lists.length).toBe(0)
  await expect.poll(pages).toEqual([])
})

test('@db without internet the phone shows no names after the event, and still sends what waits', async ({
  browser,
}) => {
  const { id } = makeEvent({ set: today })
  makePlace(id, { name: 'Asha Example' })
  makePlace(id, { name: 'Bina Example' })
  const page = await phone(browser, id)
  await expect(page.getByRole('heading', { name: '0 of 2 are here' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.context().setOffline(true)
  await page.getByRole('button', { name: 'Check in Asha Example' }).click()
  await expect(page.getByText('1 check-in waits on this phone')).toBeVisible()
  const later = Date.now() + 4 * 60 * 60 * 1000

  // The page stayed open.
  await page.clock.install({ time: later })
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(page.getByText('Open the dashboard once on every phone that scanned')).toBeVisible()
  await expect(page.getByText('Bina Example')).toHaveCount(0)
  await expect(page.getByText('1 check-in waits on this phone')).toBeVisible()
  const { lists, scans } = await kept(page)
  expect([lists.length, scans.length]).toEqual([0, 1])

  // Another page of the dashboard sends what waits here.
  await page.context().setOffline(false)
  await page.goto('/dashboard')
  await expect(page.getByText('1 check-in from this phone saved')).toBeVisible()
  await expect.poll(() => cameTo(id)).toBe(1)
  await expect.poll(async () => (await kept(page)).scans.length).toBe(0)
  await page.context().close()
})

test('@db a closed page shows no names when it is opened again after the event', async ({
  browser,
}) => {
  const { id } = makeEvent({ set: today })
  makePlace(id, { name: 'Asha Example' })
  const page = await phone(browser, id)
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await page.context().setOffline(true)
  await page.clock.install({ time: Date.now() + 4 * 60 * 60 * 1000 })
  await page.addInitScript(() => {
    // Even when the browser fails to erase them.
    IDBObjectStore.prototype.delete = () => {
      throw new Error('Made up')
    }
    new MutationObserver(() => {
      if (document.body?.innerText.includes('Asha Example')) sessionStorage.setItem('seen', 'yes')
    }).observe(document, { childList: true, characterData: true, subtree: true })
  })
  await page.reload()
  await expect(page.getByText('Open the dashboard once on every phone that scanned')).toBeVisible()
  expect(await page.evaluate(() => sessionStorage.getItem('seen'))).toBeNull()
  expect((await kept(page)).lists).toHaveLength(1)
  await page.context().close()
})

test('@db who loses the role sees no names any more, and the check-ins stay for somebody else', async ({
  page,
}) => {
  const { id } = makeEvent({ set: today })
  makePlace(id, { name: 'Asha Example' })
  const person = await makePerson('maintainer')
  await openSession(page.context(), person, true)
  await page.goto(`/dashboard/events/${id}/check-in`)
  await expect(page.getByRole('heading', { name: '0 of 1 are here' })).toBeVisible()
  sql(`update public.staff_accounts set role = 'writer' where user_id = '${person.id}'`)
  await page.getByRole('button', { name: 'Check in Asha Example' }).click()
  await expect(page.getByText('1 check-in waits on this phone')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible()
  await expect(page.getByText('Asha Example')).toHaveCount(0)
  expect(await kept(page)).toMatchObject({ lists: [], scans: [{ event: id }] })

  await page.context().clearCookies()
  await page.goto('/login')
  await expect(
    page.getByText('Check-ins wait on this phone. We send them when somebody who runs events'),
  ).toBeVisible()
  await openSession(page.context(), await makePerson('maintainer'), true)
  await page.goto(`/dashboard/events/${id}/check-in`)
  await expect(page.getByRole('heading', { name: '1 of 1 are here' })).toBeVisible()
  await expect.poll(() => cameTo(id)).toBe(1)
})

test('@db a session with the password only sets the app up from the door, and no scan is lost', async ({
  page,
  context,
}) => {
  const { id } = makeEvent({ set: today })
  makePlace(id, { name: 'Asha Example' })
  const person = await makePerson('maintainer')
  await openSession(context, person, true)
  await page.goto(`/dashboard/events/${id}/check-in`)
  await expect(page.getByRole('heading', { name: '0 of 1 are here' })).toBeVisible()
  sql(`delete from auth.mfa_factors where user_id = '${person.id}'`)
  await openSession(context, person)
  await page.getByRole('button', { name: 'Check in Asha Example' }).click()
  await expect(page.getByText('1 check-in waits on this phone')).toBeVisible()

  await page.getByRole('link', { name: 'Do the second step' }).click()
  await setUpApp(page, person)
  await expect(page).toHaveURL(`/dashboard/events/${id}/check-in`)
  await expect(page.getByRole('heading', { name: '1 of 1 are here' })).toBeVisible()
  await expect.poll(() => cameTo(id)).toBe(1)
})

test('@db the code from the sign-up and from the email opens the door', async ({
  page,
  browser,
}) => {
  const { id, slug } = makeEvent({ set: { ...today, starts_at: `now() + interval '1 hour'` } })
  await page.goto(`/events/${slug}`)
  await page.getByLabel('Full name').fill('Asha Example')
  await page.getByLabel('College email').fill(address())
  await page.getByRole('button', { name: 'Save my seat' }).click()
  await expect(page.getByRole('img', { name: 'Your QR code' })).toBeVisible()
  const link = await page.getByRole('link', { name: 'Give my seat back' }).getAttribute('href')

  await page.goto(link!)
  await expect(page.getByRole('img', { name: 'Your QR code' })).toBeVisible()
  await page.goto(link!.replace('/cancel-seat', '/ticket'))
  await expect(page.getByRole('heading', { name: 'Show this at the door' })).toBeVisible()
  const path = await page
    .getByRole('img', { name: 'Your QR code' })
    .locator('path')
    .getAttribute('d')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.goto('/ticket')
  await expect(page.getByText('This link is not complete.')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'We cannot show your QR code' })).toBeVisible()

  const door = await phone(browser, id)
  await door.getByRole('button', { name: 'Start the camera' }).click()
  await door.evaluate((d) => {
    const rows = Array.from({ length: 33 }, () => Array<boolean>(33).fill(false))
    for (const [, x, y] of d.matchAll(/M(\d+) (\d+)h/g)) rows[Number(y)]![Number(x)] = true
    ;(window as unknown as { showCode: (rows: boolean[][]) => void }).showCode(rows)
  }, path!)
  await expect(door.getByRole('heading', { name: 'Asha Example is in' })).toBeVisible()
  await door.context().close()
})

test('@db the page is closed for a writer, usable by everyone, and fits at 320 px', async ({
  page,
  browser,
}) => {
  const { id } = makeEvent({ set: today })
  makePlace(id, { name: 'A Person With A Very Long Example Name' })
  const path = `/dashboard/events/${id}/check-in`
  const other = await (await browser.newContext()).newPage()
  await openSession(other.context(), await makePerson('writer'))
  await other.goto(path)
  await expect(other.getByRole('heading', { name: 'Not part of your role' })).toBeVisible()
  await other.context().close()

  await openSession(page.context(), await makePerson('maintainer'), true)
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
    await page.goto(path)
    await expect(page.getByRole('heading', { name: '0 of 1 are here' })).toBeVisible()
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  }
  await page.getByRole('button', { name: /^Check in A Person/ }).click()
  await expect(page.getByRole('heading', { name: / is in$/ })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.setViewportSize({ width: 320, height: 700 })
  await page.addStyleTag({ content: 'html { font-size: 200% }' })
  const over = () =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  expect(await over()).toBeLessThanOrEqual(0)
  await page.getByRole('button', { name: 'Next person' }).click()
  expect(await over()).toBeLessThanOrEqual(0)
})
