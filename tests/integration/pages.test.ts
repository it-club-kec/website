import { updateTag } from 'next/cache'
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import { sendMessage } from '@/features/messages/actions'
import {
  addAddress,
  removeAddress,
  restorePage,
  savePage,
  trashPage,
  unpublishPage,
} from '@/features/site/page-actions'
import { oldAddresses } from '@/features/site/page-staff'
import { newAddress } from '@/features/site/new-address'
import { footerLinks, pageBySlug, redirects, siteSettings } from '@/features/site/queries'
import { saveSettings, setSwitch } from '@/features/site/setting-actions'
import { settingsToEdit } from '@/features/site/setting-staff'
import { switches, type SwitchName } from '@/features/site/setting-words'
import { tags } from '@/lib/cache'
import { sessionDb } from '@/lib/db/session'
import { logIn, logInWithApp, makePerson, removePeople, sql, type Person } from '../support/people'
import { browser } from '../support/request'
import { borrowSettings } from '../support/settings'
import { tag } from '../support/sql'

const run = tag()
let putBack: (() => void) | undefined

beforeEach(() => {
  browser.cookies.clear()
  vi.mocked(updateTag).mockClear()
})
afterEach(() => {
  putBack?.()
  putBack = undefined
})
afterAll(() => {
  sql(`delete from public.pages where slug like '%-${run}'`)
  sql(`delete from public.redirects where from_path like '%-${run}'`)
  removePeople()
})

const text = (words: string) => JSON.stringify([{ type: 'text', text: [{ text: words }] }])
const page = (slug: string, more = {}) => ({
  id: null as number | null,
  version: 0,
  was: 'draft' as 'draft' | 'published',
  then: 'publish' as const,
  title: `Made up ${slug}`,
  slug: `${slug}-${run}`,
  inMenu: '' as const,
  blocks: text('Be kind.'),
  ...more,
})
const settings = (version: number, more = {}) => ({
  version,
  discord: 'discord.gg/made-up',
  instagram: '',
  facebook: '',
  github: 'github.com/made-up',
  linkedin: '',
  youtube: '',
  place: 'Room 1',
  socialName: '',
  answerTime: '',
  ...more,
})
const done = <T>(answer: { ok: true; data: T } | { ok: false; message: string }) => {
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  return answer.data
}
const wrongFields = (answer: { ok: boolean; fields?: Record<string, string> }) =>
  Object.keys(answer.fields ?? {})
const settingsNow = async () => settingsToEdit(await sessionDb())

test('nobody but an admin past the second step changes pages, addresses, links or switches', async () => {
  const callers: [Person | null, string][] = [
    [null, 'login'],
    [await makePerson('writer'), 'not_allowed'],
    [await makePerson('maintainer'), 'not_allowed'],
    [await makePerson('admin'), 'second_step'],
  ]
  for (const [caller, problem] of callers) {
    browser.cookies.clear()
    if (caller) await (problem === 'second_step' ? logIn : logInWithApp)(caller)
    for (const answer of [
      await savePage(page('stranger')),
      await unpublishPage({ id: 1 }),
      await trashPage({ id: 1 }),
      await restorePage({ id: 1 }),
      await addAddress({ from: `/a-${run}`, to: '/' }),
      await removeAddress({ id: 1 }),
      await saveSettings(settings(1, { place: run })),
      await setSwitch({ name: 'forms', on: false }),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
  }
  // Other tests change this shared row meanwhile, so look only for the words of the stranger.
  expect(sql('select to_jsonb(s) from public.site_settings s')).not.toContain(run)
  expect(sql(`select count(*) from public.pages where slug like '%-${run}'`)).toBe('0')
})

test('a page is written, published, moved, thrown away and brought back', async () => {
  await logInWithApp(await makePerson('admin'))
  const draft = done(await savePage(page('rules', { then: 'save', inMenu: 'on' })))
  expect(await pageBySlug(`rules-${run}`)).toBeNull()
  const { id } = draft
  const live = done(await savePage(page('rules', { id, version: draft.version, inMenu: 'on' })))
  expect(await pageBySlug(`rules-${run}`)).toMatchObject({ title: 'Made up rules' })
  const linked = async () => (await footerLinks()).written.map(({ href }) => href)
  expect(await linked()).toContain(`/rules-${run}`)

  vi.mocked(updateTag).mockClear()
  done(
    await savePage(page('better', { id, version: live.version, was: 'published', then: 'save' })),
  )
  for (const wanted of [
    tags.pages(),
    tags.page(`rules-${run}`),
    tags.page(`better-${run}`),
    tags.redirects(),
  ]) {
    expect(updateTag).toHaveBeenCalledWith(wanted)
  }
  expect(newAddress(await redirects(), `/rules-${run}`)).toBe(`/better-${run}`)
  expect(await linked()).not.toContain(`/better-${run}`)

  // Another tab still shows it in the trash.
  expect(await restorePage({ id })).toMatchObject({ problem: 'refused' })
  expect(await pageBySlug(`better-${run}`)).not.toBeNull()
  done(await trashPage({ id }))
  expect(await pageBySlug(`better-${run}`)).toBeNull()
  expect(await savePage(page('better', { id, version: 9 }))).toMatchObject({ problem: 'refused' })
  done(await restorePage({ id }))
  expect(await pageBySlug(`better-${run}`)).toBeNull()
  expect(sql(`select state from public.pages where id = ${id}`)).toBe('draft')
})

test('two people edit one page: the second gets both versions', async () => {
  await logInWithApp(await makePerson('admin'))
  const { id, version } = done(await savePage(page('both')))
  done(await savePage(page('both', { id, version, title: 'Theirs' })))
  expect(done(await savePage(page('both', { id, version, title: 'Mine' })))).toMatchObject({
    saved: false,
    current: { title: 'Theirs' },
  })
})

test('saving an old draft form does not change a page that somebody published', async () => {
  await logInWithApp(await makePerson('admin'))
  const { id, version } = done(await savePage(page('late', { then: 'save' })))
  const theirs = done(await savePage(page('late', { id, version })))
  const old = page('late', { id, then: 'save', title: 'Unfinished' })
  // The form sends again by itself with the newest version.
  for (const known of [version, theirs.version]) {
    expect(await savePage({ ...old, version: known })).toMatchObject({
      problem: 'refused',
      message: expect.stringContaining('put this on the site'),
    })
  }
  expect(await pageBySlug(`late-${run}`)).toMatchObject({ title: 'Made up late' })
  const now = { ...old, version: theirs.version, was: 'published' as const }
  expect(done(await savePage(now))).toMatchObject({ saved: true })
})

test('mistakes are told at their field', async () => {
  await logInWithApp(await makePerson('admin'))
  done(await savePage(page('taken', { then: 'save', blocks: '[]' })))
  for (const [more, field] of [
    [{ title: ' ' }, 'title'],
    [{ slug: 'Not This' }, 'slug'],
    [{ slug: 'events' }, 'slug'],
    [{ slug: `dashboard/${run}` }, 'slug'],
    [{ slug: `taken-${run}` }, 'slug'],
    [{ blocks: '[]' }, 'blocks'],
    [{ blocks: '[{"type":"image","mediaId":999999999,"caption":""}]' }, 'blocks.0.mediaId'],
  ] as const) {
    expect(wrongFields(await savePage(page('wrong', more)))).toEqual([field])
  }
  for (const [address, field] of [
    [{ from: 'rules', to: '/' }, 'from'],
    [{ from: '/', to: '/team' }, 'from'],
    [{ from: `/a-${run}?x=1`, to: '/team' }, 'from'],
    [{ from: `/a-${run}`, to: 'https://evil.example' }, 'to'],
    [{ from: `/a-${run}`, to: '//evil.example' }, 'to'],
    [{ from: `/a-${run}/`, to: `/a-${run}` }, 'to'],
  ] as const) {
    expect(wrongFields(await addAddress(address))).toEqual([field])
  }
})

test('an old address is added once and removed', async () => {
  await logInWithApp(await makePerson('admin'))
  const address = { from: `/old-${run}`, to: '/team' }
  done(await addAddress(address))
  expect(newAddress(await redirects(), address.from)).toBe('/team')
  expect(wrongFields(await addAddress(address))).toEqual(['from'])
  const row = (await oldAddresses()).addresses.find(({ from }) => from === address.from)
  done(await removeAddress({ id: row!.id }))
  expect(newAddress(await redirects(), address.from)).toBeNull()
})

test('the links of the club reach the footer, and an empty one is not shown', async () => {
  putBack = await borrowSettings()
  await logInWithApp(await makePerson('admin'))
  const { version } = await settingsNow()
  done(await saveSettings(settings(version)))
  expect(updateTag).toHaveBeenCalledWith(tags.site())
  expect((await footerLinks()).social.map(({ href }) => href)).toEqual([
    'https://discord.gg/made-up',
    'https://github.com/made-up',
  ])
  expect(await siteSettings()).toMatchObject({ place: 'Room 1', socialName: '' })
  expect(done(await saveSettings(settings(version, { place: 'Room 2' })))).toMatchObject({
    saved: false,
    current: { place: 'Room 1' },
  })
  const next = (await settingsNow()).version
  expect(wrongFields(await saveSettings(settings(next, { discord: '' })))).toEqual(['discord'])
})

test('every switch goes off and on, and the forms say so', async () => {
  putBack = await borrowSettings()
  await logInWithApp(await makePerson('admin'))
  const send = () =>
    sendMessage({
      requestId: crypto.randomUUID(),
      name: 'Made Up',
      email: `off-${run}@example.test`,
      about: 'other',
      message: 'Hello',
    })
  for (const name of Object.keys(switches) as SwitchName[]) {
    done(await setSwitch({ name, on: false }))
    const { on } = await settingsNow()
    expect(Object.entries(on).filter(([, value]) => !value)).toEqual([[name, false]])
    if (name === 'forms') {
      expect(await send()).toMatchObject({
        problem: 'refused',
        message: 'The club switched this off for now. Please try again later.',
      })
    }
    done(await setSwitch({ name, on: true }))
  }
  done(await send())
  sql(`delete from public.messages where email = 'off-${run}@example.test'`)
})
