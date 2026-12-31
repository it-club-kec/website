import { updateTag } from 'next/cache'
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest'
import {
  restoreNotice,
  saveNotice,
  saveStrip,
  stopNotice,
  trashNotice,
} from '@/features/site/notice-actions'
import { staffNotices, stripToEdit } from '@/features/site/notice-staff'
import { currentNotices, homeStrip } from '@/features/site/queries'
import { tags } from '@/lib/cache'
import { sessionDb } from '@/lib/db/session'
import { toNepalInput } from '@/lib/time'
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
  sql(`delete from public.notices where title like '%-${run}'`)
  removePeople()
})

const hours = (n: number) => toNepalInput(new Date(Date.now() + n * 3_600_000).toISOString())
const notice = (title: string, more = {}) => ({
  id: null as number | null,
  version: 0,
  requestId: crypto.randomUUID() as string,
  was: 'draft' as 'draft' | 'published',
  then: 'publish' as const,
  title: `${title} -${run}`,
  message: 'Come and see.',
  button: '',
  link: '',
  starts: hours(-1),
  ends: hours(2),
  ...more,
})
const strip = (version: number, more = {}) => ({
  version,
  shows: 'own' as const,
  label: 'News',
  message: 'Photos are up.',
  button: 'See photos',
  link: '/gallery',
  starts: '',
  ends: '',
  emptyText: 'Nothing is planned.',
  ...more,
})
const done = <T>(answer: { ok: true; data: T } | { ok: false; message: string }) => {
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  return answer.data
}
const shown = async () =>
  (await currentNotices()).map(({ title }) => title).filter((title) => title.endsWith(run))

test('nobody but an admin past the second step changes a notice or the strip', async () => {
  const callers: [Person | null, string][] = [
    [null, 'login'],
    [await makePerson('admin', 'disabled'), 'not_allowed'],
    [await makePerson('writer'), 'not_allowed'],
    [await makePerson('maintainer'), 'not_allowed'],
    [await makePerson('admin'), 'second_step'],
  ]
  for (const [caller, problem] of callers) {
    browser.cookies.clear()
    if (caller) await (problem === 'second_step' ? logIn : logInWithApp)(caller)
    for (const answer of [
      await saveNotice(notice('Stranger')),
      await stopNotice({ id: 1 }),
      await trashNotice({ id: 1 }),
      await restoreNotice({ id: 1 }),
      await saveStrip(strip(1, { label: run })),
    ]) {
      expect(answer).toMatchObject({ ok: false, problem })
    }
  }
  // Other tests change this shared row meanwhile, so look only for the words of the stranger.
  expect(sql('select to_jsonb(h) from public.home_strip h')).not.toContain(run)
  expect(sql(`select count(*) from public.notices where title like '%-${run}'`)).toBe('0')
})

test('a notice is on the site only while it is on, and comes back from the trash as a draft', async () => {
  await logInWithApp(await makePerson('admin'))
  const { id } = done(await saveNotice(notice('Now', { button: 'Look', link: '/events' })))
  done(await saveNotice(notice('Draft', { then: 'save' })))
  done(await saveNotice(notice('Later', { starts: hours(1) })))
  expect(updateTag).toHaveBeenCalledWith(tags.notices())
  expect(await shown()).toEqual([`Now -${run}`])

  const now = Date.now()
  const titles = async (show?: Parameters<typeof staffNotices>[0]) =>
    (await staffNotices(show, now)).notices
      .map(({ title }) => title)
      .filter((title) => title.endsWith(run))
  expect(await titles('on')).toEqual([`Now -${run}`])
  expect(await titles('planned')).toEqual([`Later -${run}`])
  expect(await titles('draft')).toEqual([`Draft -${run}`])

  // Another tab still shows it in the trash.
  expect(await restoreNotice({ id })).toMatchObject({ problem: 'refused' })
  expect(await shown()).toEqual([`Now -${run}`])
  done(await trashNotice({ id }))
  expect(await shown()).toEqual([])
  expect(await titles('trash')).toEqual([`Now -${run}`])
  expect(await saveNotice({ ...notice('Now'), id, version: 2 })).toMatchObject({ ok: false })
  done(await restoreNotice({ id }))
  expect(await shown()).toEqual([])
  expect(await titles('draft')).toContain(`Now -${run}`)
})

test('two people edit one notice: the second gets both versions', async () => {
  await logInWithApp(await makePerson('admin'))
  const mine = notice('Both', { then: 'save' })
  const { id, version } = done(await saveNotice(mine))
  done(await saveNotice({ ...mine, id, version, message: 'Theirs' }))
  expect(done(await saveNotice({ ...mine, id, version, message: 'Mine' }))).toMatchObject({
    saved: false,
    current: { message: 'Theirs', starts: mine.starts },
  })
})

test('saving an old draft form does not change a notice that somebody turned on', async () => {
  await logInWithApp(await makePerson('admin'))
  const mine = notice('Old', { then: 'save' })
  const { id, version } = done(await saveNotice(mine))
  const theirs = done(await saveNotice({ ...mine, id, version, then: 'publish' }))
  for (const known of [version, theirs.version]) {
    const late = { ...mine, id, version: known, message: 'Unfinished' }
    expect(await saveNotice(late)).toMatchObject({ problem: 'refused' })
  }
  expect(sql(`select message from public.notices where id = ${id}`)).toBe('Come and see.')
})

test('a new notice sent again after a lost answer is made once', async () => {
  await logInWithApp(await makePerson('admin'))
  const mine = notice('Once', { then: 'save' })
  const first = done(await saveNotice(mine))
  const again = done(await saveNotice({ ...mine, message: 'Better words' }))
  expect(again).toMatchObject({ id: first.id, saved: true, current: { message: 'Better words' } })
  // Somebody changed it since then, so the old form gets both versions.
  expect(done(await saveNotice(mine))).toMatchObject({
    id: first.id,
    saved: false,
    current: { message: 'Better words' },
  })
  expect(sql(`select count(*) from public.notices where title = 'Once -${run}'`)).toBe('1')
})

test('mistakes are told at their field', async () => {
  await logInWithApp(await makePerson('admin'))
  for (const [more, fields] of [
    [{ title: ' ', message: '' }, ['message', 'title']],
    [{ button: 'Look' }, ['link']],
    [{ link: '/events' }, ['button']],
    [{ button: 'Look', link: '//evil.example' }, ['link']],
    [{ button: 'Look', link: 'javascript:alert(1)' }, ['link']],
    [{ starts: '', ends: '' }, ['ends', 'starts']],
    [{ starts: hours(3), ends: hours(2) }, ['ends']],
    [{ starts: hours(-3), ends: hours(-2) }, ['ends']],
  ] as const) {
    const answer = await saveNotice(notice('Wrong', more))
    expect(Object.keys((!answer.ok && answer.fields) || {}).toSorted()).toEqual(fields)
  }
})

test('the strip says our words, or the next event, or is gone', async () => {
  putBack = await borrowSettings()
  await logInWithApp(await makePerson('admin'))
  const version = async () => (await stripToEdit(await sessionDb())).version
  const start = await version()
  done(await saveStrip(strip(start)))
  expect(updateTag).toHaveBeenCalledWith(tags.homeStrip())
  expect(await homeStrip()).toMatchObject({
    message: { text: 'Photos are up.', button: { href: '/gallery' } },
  })
  const planned = { starts: hours(1), ends: hours(2), message: 'A secret plan.' }
  done(await saveStrip(strip(await version(), planned)))
  expect(await homeStrip()).toEqual({ message: null, emptyText: 'Nothing is planned.' })
  done(await saveStrip(strip(await version())))
  expect(done(await saveStrip(strip(start, { message: 'Late' })))).toMatchObject({
    saved: false,
    current: { message: 'Photos are up.' },
  })
  expect(await saveStrip(strip(await version(), { message: ' ' }))).toMatchObject({
    fields: { message: 'Write a message.' },
  })
  done(await saveStrip(strip(await version(), { shows: 'event' })))
  expect(await homeStrip()).toEqual({ message: null, emptyText: 'Nothing is planned.' })
  done(await saveStrip(strip(await version(), { shows: 'nothing' })))
  expect(await homeStrip()).toBeNull()
})
