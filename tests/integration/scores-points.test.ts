import { randomBytes, randomUUID } from 'node:crypto'
import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { challengeForStaff, challengesOf } from '@/features/scores/challenges'
import { pointLines } from '@/features/scores/lines'
import { connectRepository, givePoints, undoPoints } from '@/features/scores/points-actions'
import { repositoriesOf, repositoryOf } from '@/features/scores/repositories'
import { currentAccount, type Staff } from '@/lib/auth/staff'
import { tags } from '@/lib/cache'
import { makeArena } from '../support/arenas'
import { makeChallenge, makeTeam, points, removeTeams } from '../support/dristi'
import { logInWithApp, makePerson, removePeople, sql, tag } from '../support/people'
import { mine, removeMine } from '../support/registrations'
import { logInAsAdmin, refusals } from '../support/scores'

const maintainer = await makePerson('maintainer')
const second = await makePerson('maintainer')
beforeEach(async () => {
  await logInWithApp(maintainer)
  vi.mocked(updateTag).mockClear()
})
afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

const someTeam = (event: number) => makeTeam(event, randomBytes(32).toString('base64url')).id
const line = (team: number, more = {}) => ({
  requestId: randomUUID(),
  team,
  way: 'give' as const,
  points: '10',
  reason: `Demo ${tag()}`,
  again: false,
  ...more,
})
const linesIn = (team: number) =>
  Number(sql(`select count(*) from public.score_entries where team_id = ${team}`))

test('only a maintainer or an admin past the second step changes points', async () => {
  const { id } = makeArena('hackathon')
  const team = someTeam(id)
  await givePoints(line(team))
  const entry = Number(sql(`select id from public.score_entries where team_id = ${team}`))
  vi.mocked(updateTag).mockClear()
  const work = async () => [
    await givePoints(line(team)),
    await undoPoints({ requestId: randomUUID(), entry }),
    await connectRepository({ team, repository: `${mine}/one` }),
  ]
  expect(await refusals(work)).toEqual([])
  expect(points(team)).toBe(10)
  expect(linesIn(team)).toBe(1)
  expect(sql(`select count(*) from public.repositories where team_id = ${team}`)).toBe('0')
  expect(updateTag).not.toHaveBeenCalled()
  await logInAsAdmin()
  expect((await work()).map(({ ok }) => ok)).toEqual([true, true, true])
  expect(updateTag).toHaveBeenCalledWith(tags.dristi())
})

test('one request sent many times, at once and again later, counts once', async () => {
  const team = someTeam(makeArena('ctf').id)
  const typed = line(team, { points: '25' })
  const answers = await Promise.all(Array.from({ length: 8 }, () => givePoints(typed)))
  expect(answers.map((answer) => answer.ok && answer.data).sort()).toEqual([
    ...Array(7).fill('repeated'),
    'saved',
  ])
  expect(await givePoints(typed)).toEqual({ ok: true, data: 'repeated' })
  expect(points(team)).toBe(25)
  expect(linesIn(team)).toBe(1)
})

test('two people with the same line are asked, and different lines at once all count', async () => {
  const team = someTeam(makeArena('games').id)
  const typed = line(team)
  expect(await givePoints(typed)).toMatchObject({ data: 'saved' })
  await logInWithApp(second)
  const theirs = { ...typed, requestId: randomUUID() }
  vi.mocked(updateTag).mockClear()
  expect(await givePoints(theirs)).toMatchObject({ data: 'same_line' })
  expect(updateTag).not.toHaveBeenCalled()
  expect(points(team)).toBe(10)
  expect(await givePoints({ ...theirs, again: true })).toMatchObject({ data: 'saved' })
  expect(await givePoints({ ...theirs, again: true })).toMatchObject({ data: 'repeated' })
  expect(points(team)).toBe(20)
  await Promise.all([1, 2, 3, 4, 5].map((n) => givePoints(line(team, { points: String(n) }))))
  expect(points(team)).toBe(35)
  expect(await givePoints(line(team, { way: 'take', points: '5' }))).toMatchObject({ ok: true })
  expect(points(team)).toBe(30)
})

test('a line that was undone in between does not count, and the answer says so', async () => {
  const team = someTeam(makeArena('ctf').id)
  const typed = line(team)
  await givePoints(typed)
  const [first] = await pointLines({ team }, (await currentAccount()) as Staff, 10)
  await undoPoints({ requestId: randomUUID(), entry: first!.id })
  expect(await givePoints(typed)).toEqual({ ok: true, data: 'undone' })
  expect(points(team)).toBe(0)
})

test('an undo works once, and not for an undo or a match', async () => {
  const { id } = makeArena('ctf')
  const team = someTeam(id)
  await givePoints(line(team, { points: '40', reason: 'Made up' }))
  const staff = (await currentAccount()) as Staff
  const [first] = await pointLines({ team }, staff, 10)
  expect(first).toMatchObject({ points: 40, by: 'you', kind: 'hand', isUndone: false })
  const undo = (entry: number) => undoPoints({ requestId: randomUUID(), entry })
  const answers = await Promise.all([undo(first!.id), undo(first!.id), undo(first!.id)])
  expect(answers.every(({ ok }) => ok)).toBe(true)
  expect(points(team)).toBe(0)
  const [reverse, old] = await pointLines({ event: id }, staff, 10)
  expect(reverse).toMatchObject({ points: -40, kind: 'undo', isUndone: false })
  expect(old).toMatchObject({ id: first!.id, isUndone: true })
  expect(await undo(reverse!.id)).toMatchObject({ problem: 'refused' })
  expect(await undo(999_999_999)).toMatchObject({ problem: 'refused' })
  expect(linesIn(team)).toBe(2)

  await logInWithApp(second)
  const seen = await pointLines({ team }, (await currentAccount()) as Staff, 10)
  expect(seen.map(({ by }) => by)).toEqual(['another organizer', 'another organizer'])
})

test('a line of a solved challenge says so', async () => {
  const { id } = makeArena('ctf')
  const team = someTeam(id)
  const challenge = makeChallenge(id)
  sql(`with s as (insert into public.solves (team_id, challenge_id)
      values (${team}, ${challenge.id}) returning id)
    insert into public.score_entries (team_id, points, reason, request_id, solve_id)
      select ${team}, 100, 'Made up puzzle', gen_random_uuid(), id from s`)
  const [solve] = await pointLines({ team }, (await currentAccount()) as Staff, 10)
  expect(solve).toMatchObject({ kind: 'solve', by: 'the website' })

  // One more team keeps its solve.
  const other = someTeam(id)
  sql(`insert into public.solves (team_id, challenge_id) values (${other}, ${challenge.id})`)
  const seen = async () => ({
    count: (await challengesOf(id)).challenges[0]!.solved,
    teams: (await challengeForStaff(id, challenge.id))!.solves.map((one) => one.team.id),
  })
  expect(await seen()).toEqual({ count: 2, teams: [team, other] })
  await undoPoints({ requestId: randomUUID(), entry: solve!.id })
  expect(await seen()).toEqual({ count: 1, teams: [other] })
})

test('connects a repository, says when one is taken, and counts what GitHub sent', async () => {
  const { id } = makeArena('hackathon', {
    set: { starts_at: `now() - interval '5 hours'`, ends_at: `now() + interval '5 hours'` },
  })
  const [one, two] = [someTeam(id), someTeam(id)]
  const name = `${mine}/bus-${tag()}`
  expect(
    await connectRepository({ team: one, repository: `https://github.com/${name}.git` }),
  ).toMatchObject({ ok: true })
  expect(await connectRepository({ team: two, repository: name.toUpperCase() })).toMatchObject({
    fields: { repository: expect.stringContaining('Another team') },
  })
  const ctfTeam = someTeam(makeArena('ctf').id)
  expect(await connectRepository({ team: ctfTeam, repository: `${mine}/x` })).toMatchObject({
    problem: 'refused',
  })
  const [starts, ends] = sql(`select starts_at, ends_at from public.events where id = ${id}`).split(
    '|',
  )
  const event = { id, startsAt: starts!, endsAt: ends! }
  expect(await repositoryOf(one, event, Date.now())).toMatchObject({ name, isHeard: false })

  const push = (delivery: string, shas: string[]) =>
    sql(`select public.github_push('${mine}-${delivery}', ${1e12 + one}, '${name}',
      '${JSON.stringify(shas.map((sha) => ({ id: sha, sha: sha.repeat(40), message: 'Work', files: 2 })))}')`)
  push('a', ['a', 'b'])
  push('b', ['c'])
  const teams = await repositoriesOf(event, Date.now())
  expect(teams.find((team) => team.id === one)?.repository).toMatchObject({
    isHeard: true,
    commits: 3,
    pushes: 2,
  })
  expect(teams.find((team) => team.id === two)?.repository).toBeNull()
  expect((await repositoryOf(one, event, Date.now()))?.latest).toHaveLength(3)
})
