import { randomBytes } from 'node:crypto'
import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { changeMatch, planGame, removeGame, saveResult } from '@/features/scores/match-actions'
import { matchesOf, type StaffMatch } from '@/features/scores/matches'
import { tags } from '@/lib/cache'
import { makeArena } from '../support/arenas'
import { makeTeam, points, removeTeams } from '../support/dristi'
import { logInWithApp, makePerson, removePeople } from '../support/people'
import { removeMine } from '../support/registrations'
import { logInAsAdmin, refusals } from '../support/scores'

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

const someTeams = (event: number, count: number) =>
  Array.from({ length: count }, () => makeTeam(event, randomBytes(32).toString('base64url')).id)
const plan = (event: number, teams: number[], more = {}) =>
  planGame({ event, game: 'Chess', teams: teams.map(String), ...more })
const at = async (event: number, round: number, slot: number) =>
  (await matchesOf(event)).find((one) => one.round === round && one.slot === slot)!
const result = (match: StaffMatch, score1: number, score2: number, more = {}) => ({
  ...{ id: match.id, version: match.version, state: 'done' as const },
  ...{ score1: String(score1), score2: String(score2), clearLater: false },
  teams: match.sides.map((side) => side?.id ?? null) as [number | null, number | null],
  ...more,
})
const saved = { ok: true, data: { state: 'saved' } }

test('only a maintainer or an admin past the second step changes matches', async () => {
  const { id } = makeArena('games')
  const teams = someTeams(id, 2)
  await plan(id, teams)
  const final = await at(id, 1, 1)
  vi.mocked(updateTag).mockClear()
  const work = async () => [
    await planGame({ event: id, game: 'Ludo', teams: teams.map(String) }),
    await changeMatch({ id: final.id, version: final.version, starts: '2030-01-12T10:00' }),
    await saveResult(result({ ...final, version: final.version + 1 }, 2, 1)),
    await removeGame({ event: id, game: 'Ludo' }),
  ]
  expect(await refusals(work)).toEqual([])
  expect(await matchesOf(id)).toEqual([final])
  expect(updateTag).not.toHaveBeenCalled()
  await logInAsAdmin()
  expect((await work()).map(({ ok }) => ok)).toEqual([true, true, true, true])
  expect(updateTag).toHaveBeenCalledWith(tags.dristi())
})

test('plans all matches once, with times, and only teams of this event', async () => {
  const { id } = makeArena('games')
  const teams = someTeams(id, 5)
  const answers = await Promise.all(
    [1, 2, 3].map(() => plan(id, teams, { starts: '2030-01-12T10:00', minutes: '30' })),
  )
  expect(answers.filter(({ ok }) => ok)).toHaveLength(1)
  expect(answers.find(({ ok }) => !ok)).toMatchObject({
    fields: { game: expect.stringContaining('already') },
  })
  const matches = await matchesOf(id)
  expect(matches).toHaveLength(4)
  expect(matches.map((match) => Date.parse(match.at!))).toEqual(
    [0, 30, 60, 90].map((minutes) => Date.parse('2030-01-12T04:15:00Z') + minutes * 60_000),
  )
  const drawn = matches.flatMap(({ sides }) => sides.flatMap((side) => side?.id ?? []))
  expect(drawn.toSorted()).toEqual(teams.toSorted())

  const stranger = someTeams(makeArena('games').id, 1)
  expect(
    await planGame({ event: id, game: 'Ludo', teams: [...teams, ...stranger].map(String) }),
  ).toMatchObject({ problem: 'refused' })
  expect(await plan(id, teams.slice(0, 1))).toMatchObject({ problem: 'invalid' })
})

test('a tournament of six: every winner goes on, and each win gives three points once', async () => {
  const { id } = makeArena('games')
  const teams = someTeams(id, 6)
  await plan(id, teams)
  for (const { round, slot } of await matchesOf(id)) {
    const match = await at(id, round, slot)
    expect(match.sides.every(Boolean), `round ${round}, place ${slot}`).toBe(true)
    const typed = result(match, 3, 1)
    const twice = await Promise.all([saveResult(typed), saveResult(typed), saveResult(typed)])
    expect(twice).toEqual([saved, saved, saved])
    expect(await saveResult(typed)).toEqual(saved)
  }
  const matches = await matchesOf(id)
  expect(matches).toHaveLength(5)
  expect(matches.every(({ state }) => state === 'done')).toBe(true)
  const wins = teams.map((team) => matches.filter(({ sides }) => sides[0]?.id === team).length)
  expect(teams.map(points)).toEqual(wins.map((count) => count * 3))
})

test('says when somebody else saved first, and saves nothing then', async () => {
  const { id } = makeArena('games')
  const [one, two] = someTeams(id, 2) as [number, number]
  await plan(id, [one, two])
  const match = await at(id, 1, 1)
  const winner = match.sides[0]!.id
  expect(await saveResult(result(match, 2, 1))).toEqual(saved)
  const late = await saveResult(result(match, 0, 4))
  expect(late).toMatchObject({
    ok: true,
    data: { state: 'theirs', match: { score1: 2, score2: 1, version: match.version + 1 } },
  })
  expect(points(winner)).toBe(3)
  const now = await at(id, 1, 1)
  expect(await saveResult(result(now, 0, 4))).toEqual(saved)
  expect(points(winner)).toBe(0)
  expect(points(winner === one ? two : one)).toBe(3)
})

test('a correction asks before it throws a later result away', async () => {
  const { id } = makeArena('games')
  await plan(id, someTeams(id, 4))
  const [first, second] = [await at(id, 1, 1), await at(id, 1, 2)]
  await saveResult(result(first, 1, 0))
  await saveResult(result(second, 1, 0))
  await saveResult(result(await at(id, 2, 1), 5, 2))
  const [wrong, right] = first.sides.map((side) => side!.id) as [number, number]
  expect(points(wrong)).toBe(6)

  const now = await at(id, 1, 1)
  expect(await saveResult(result(now, 0, 1))).toEqual({ ok: true, data: { state: 'later' } })
  expect(await at(id, 1, 1)).toEqual(now)
  expect(points(wrong)).toBe(6)
  // Another score with the same winner changes nothing later, so nobody is asked.
  expect(await saveResult(result(now, 7, 0))).toEqual(saved)
  expect(await at(id, 2, 1)).toMatchObject({ state: 'done' })

  const again = await at(id, 1, 1)
  expect(await saveResult(result(again, 0, 1, { clearLater: true }))).toEqual(saved)
  expect([points(wrong), points(right)]).toEqual([0, 3])
  expect(await at(id, 2, 1)).toMatchObject({
    state: 'next',
    score1: null,
    sides: [{ id: right }, { id: second.sides[0]!.id }],
  })
})

test('a running score, a draw, a match without teams, and a result taken away', async () => {
  const { id } = makeArena('games')
  await plan(id, someTeams(id, 4))
  const match = await at(id, 1, 1)
  expect(await saveResult(result(match, 1, 1, { state: 'live' }))).toEqual(saved)
  const live = await at(id, 1, 1)
  expect(live).toMatchObject({ state: 'live', score1: 1, score2: 1 })
  expect(await saveResult(result(live, 2, 2))).toMatchObject({
    fields: { score2: expect.stringContaining('has to win') },
  })
  expect(await saveResult(result(await at(id, 2, 1), 1, 0))).toMatchObject({ problem: 'refused' })
  await saveResult(result(live, 2, 1))
  const winner = match.sides[0]!.id
  expect(points(winner)).toBe(3)
  const done = await at(id, 1, 1)
  expect(await saveResult(result(done, 0, 0, { state: 'next' }))).toEqual(saved)
  expect(points(winner)).toBe(0)
  expect((await at(id, 2, 1)).sides).toEqual([null, null])
  expect(await removeGame({ event: id, game: 'Chess' })).toMatchObject({ problem: 'refused' })
  expect(await matchesOf(id)).toHaveLength(3)
})

test('teams and times change only where nobody comes from an earlier match', async () => {
  const { id } = makeArena('games')
  const teams = someTeams(id, 4)
  await plan(id, teams.slice(0, 3))
  const [early, final] = [await at(id, 1, 2), await at(id, 2, 1)]
  const spare = String(teams[3])
  const about = { id: final.id, version: final.version }
  expect(await changeMatch({ ...about, team2: spare })).toMatchObject({ problem: 'refused' })
  const busy = String(early.sides[0]!.id)
  expect(await changeMatch({ ...about, team1: busy })).toMatchObject({
    fields: { team1: expect.stringContaining('another match') },
  })
  const change = { ...about, team1: spare, starts: '2030-01-12T18:00' }
  expect(await changeMatch(change)).toMatchObject({ ok: true })
  expect(await changeMatch({ ...change, team1: '' })).toMatchObject({ problem: 'changed' })
  expect((await at(id, 2, 1)).sides[0]?.id).toBe(teams[3])
  expect(await removeGame({ event: id, game: 'Chess' })).toMatchObject({ ok: true })
  expect(await removeGame({ event: id, game: 'Chess' })).toMatchObject({ ok: true })
  expect(await matchesOf(id)).toEqual([])
})

test('the same numbers for other teams are not my result', async () => {
  const { id } = makeArena('games')
  await plan(id, someTeams(id, 2))
  const match = await at(id, 1, 1)
  expect(await saveResult(result(match, 2, 1))).toEqual(saved)
  const other = { ...match, sides: [match.sides[1], match.sides[0]] as StaffMatch['sides'] }
  expect(await saveResult(result(other, 2, 1))).toMatchObject({ data: { state: 'theirs' } })
})

test('two people cannot put one team into two matches at the same moment', async () => {
  const { id } = makeArena('games')
  const teams = someTeams(id, 9)
  await plan(id, teams.slice(0, 8))
  const spare = String(teams[8])
  const first = (await matchesOf(id)).filter(({ round }) => round === 1)
  const answers = await Promise.all(
    first.map(({ id, version }) => changeMatch({ id, version, team1: spare })),
  )
  expect(answers.filter(({ ok }) => ok)).toHaveLength(1)
  const places = (await matchesOf(id)).flatMap(({ sides }) => sides.map((side) => side?.id))
  expect(places.filter((team) => team === teams[8])).toHaveLength(1)
})
