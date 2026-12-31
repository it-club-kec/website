import { afterAll, beforeEach, expect, test } from 'vitest'
import { savePage, trashPage } from '@/features/site/page-actions'
import type { ActivityRow } from '@/features/staff/activity'
import { activityFile, bringBack } from '@/features/staff/activity-actions'
import { activityBefore } from '@/features/staff/overview'
import { logIn, logInWithApp, makePerson, removePeople, sql } from '../support/people'
import { browser } from '../support/request'
import { tag } from '../support/sql'

const run = tag()

beforeEach(() => browser.cookies.clear())
afterAll(() => {
  sql(`delete from public.pages where slug like '%-${run}'`)
  removePeople()
})

test('only an admin past the second step downloads or brings back', async () => {
  for (const [role, problem] of [
    ['writer', 'not_allowed'],
    ['maintainer', 'not_allowed'],
    ['admin', 'second_step'],
  ] as const) {
    browser.cookies.clear()
    await (problem === 'second_step' ? logIn : logInWithApp)(await makePerson(role))
    expect(await activityFile({ text: '' })).toMatchObject({ ok: false, problem })
    expect(await bringBack({ table: 'pages', id: 1 })).toMatchObject({ ok: false, problem })
  }
})

test('a deleted page is found, downloaded and brought back as a draft', async () => {
  await logInWithApp(await makePerson('admin'))
  const page = await savePage({
    id: null,
    version: 0,
    was: 'draft',
    then: 'publish',
    title: `Found ${run}`,
    slug: `found-${run}`,
    inMenu: '',
    blocks: '[{"type":"heading","text":"Hello"}]',
  })
  const id = page.ok ? page.data.id : 0
  await trashPage({ id })
  const lines = (): Promise<ActivityRow[]> =>
    activityBefore(undefined, 50, { area: 'website', text: `Found ${run}` })
  expect((await lines()).map((row) => row.can_return)).toEqual([true, false])
  expect(await activityBefore(undefined, 50, { area: 'accounts', text: `Found ${run}` })).toEqual(
    [],
  )

  const file = await activityFile({ area: 'website', text: `Found ${run}` })
  expect(file).toMatchObject({ ok: true, data: { isAll: true } })
  expect(file.ok && file.data.text).toContain(`deleted a page: Found ${run}`)

  expect(await bringBack({ table: 'pages', id })).toMatchObject({ ok: true })
  expect(sql(`select state, deleted_at is null from public.pages where id = ${id}`)).toBe('draft|t')
  expect((await lines()).some((row) => row.can_return)).toBe(false)
  expect(await bringBack({ table: 'pages', id })).toMatchObject({ ok: false, problem: 'refused' })
})
