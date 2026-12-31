import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { planArena } from '@/features/scores/festival-actions'
import { festivalPlan, festivals } from '@/features/scores/festivals'
import { tags } from '@/lib/cache'
import { makeChallenge, makeTeam, makeTeamEvent, removeTeams, setFlag } from '../support/dristi'
import { logInWithApp, makePerson, removePeople, sql, tag } from '../support/people'
import { removeMine } from '../support/registrations'
import { logInAsAdmin, refusals } from '../support/scores'
import { makeArena, makeFestival } from '../support/arenas'

const maintainer = await makePerson('maintainer')
beforeEach(async () => {
  await logInWithApp(maintainer)
  vi.mocked(updateTag).mockClear()
})
afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

const planned = (festival: number) =>
  sql(`select event_id, arena, team_size from public.festival_events
    where festival_id = ${festival} order by arena`)

test('only a maintainer or an admin past the second step plans a festival', async () => {
  const festival = makeFestival()
  const { id } = makeTeamEvent('ctf', { set: { state: `'draft'` } })
  const plan = () =>
    planArena({ festival, arena: 'ctf', event: String(id), teamSize: '3', was: null })
  expect(await refusals(async () => [await plan()])).toEqual([])
  expect(planned(festival)).toBe('')
  await logInAsAdmin()
  expect(await plan()).toMatchObject({ ok: true })
  expect(planned(festival)).toBe(`${id}|ctf|3`)
  expect(updateTag).toHaveBeenCalledWith(tags.dristi())
})

test('choosing, changing and taking out an event, each safe to send twice', async () => {
  const festival = makeFestival()
  const [first, second] = [makeTeamEvent('games').id, makeTeamEvent('games').id]
  const part = { festival, arena: 'games' as const }
  const add = { ...part, event: String(first), teamSize: '5', was: null }
  expect(await planArena(add)).toMatchObject({ ok: true })
  expect(await planArena(add)).toMatchObject({ ok: true })
  const change = {
    ...part,
    event: String(second),
    teamSize: '2',
    was: { event: first, teamSize: 5 },
  }
  expect(await planArena(change)).toMatchObject({ ok: true })
  expect(await planArena(change)).toMatchObject({ ok: true })
  expect(planned(festival)).toBe(`${second}|games|2`)

  // Somebody else still sees the first plan. Their change must not win without them knowing.
  expect(await planArena({ ...change, teamSize: '9' })).toMatchObject({ problem: 'changed' })
  expect(await planArena({ ...change, event: '' })).toMatchObject({ problem: 'changed' })
  expect(planned(festival)).toBe(`${second}|games|2`)

  const out = { ...part, event: '', teamSize: '2', was: { event: second, teamSize: 2 } }
  expect(await planArena(out)).toMatchObject({ ok: true })
  expect(await planArena(out)).toMatchObject({ ok: true })
  expect(planned(festival)).toBe('')
})

test('refuses an event of another kind, of another festival, and a festival that is none', async () => {
  const taken = makeArena('ctf')
  const festival = makeFestival()
  const games = makeTeamEvent('games').id
  const plan = (event: number, to = festival) =>
    planArena({ festival: to, arena: 'ctf', event: String(event), teamSize: '4', was: null })
  expect(await plan(games)).toMatchObject({ fields: { event: expect.stringContaining('CTF') } })
  expect(await plan(taken.id)).toMatchObject({
    fields: { event: expect.stringContaining('another festival') },
  })
  expect(await plan(taken.id, games)).toMatchObject({ problem: 'refused' })
  expect(await plan(999_999_999)).toMatchObject({ problem: 'invalid' })
  expect(planned(festival)).toBe('')
})

test('the plan counts teams, drafts and flags, and leaves blocked teams and the trash out', async () => {
  const { id, festival } = makeArena('ctf', { teamSize: 3 })
  const [ready, open, gone] = [makeChallenge(id), makeChallenge(id), makeChallenge(id)]
  setFlag(ready.id, Buffer.alloc(32, 1).toString('base64url'))
  sql(`update public.challenges set deleted_at = now() where id = ${gone.id}`)
  sql(`update public.challenges set state = 'draft' where id = ${open.id}`)
  makeTeam(id, Buffer.from(`${tag()}${tag()}${tag()}xx`).toString('base64url'))
  const blocked = makeTeam(id, Buffer.from(`${tag()}${tag()}${tag()}yy`).toString('base64url'))
  sql(`update public.teams set blocked = true where id = ${blocked.id}`)

  const plan = await festivalPlan(festival)
  expect(plan).toMatchObject({ isPublished: false, arenas: { hackathon: null, games: null } })
  expect(plan?.arenas.ctf).toMatchObject({ teamSize: 3, event: { id, teams: 1 } })
  expect(plan?.arenas.ctf?.event.challenges.map((one) => [one.isPublished, one.hasFlag])).toEqual(
    expect.arrayContaining([
      [true, true],
      [false, false],
    ]),
  )
  expect(plan?.arenas.ctf?.event.challenges).toHaveLength(2)
  expect(await festivals()).toContainEqual(
    expect.objectContaining({ id: festival, hasArenas: true }),
  )
  expect(await festivalPlan(id)).toBeNull()
})
