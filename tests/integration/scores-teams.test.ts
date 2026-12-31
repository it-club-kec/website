import { randomBytes, randomUUID } from 'node:crypto'
import { updateTag } from 'next/cache'
import { afterAll, beforeEach, expect, test, vi } from 'vitest'
import { codeHash } from '@/features/dristi/secrets'
import { addTeam, blockTeam, giveNewCode } from '@/features/scores/team-actions'
import { teamOr404, teamsOf } from '@/features/scores/teams'
import { tags } from '@/lib/cache'
import { makeArena } from '../support/arenas'
import { makeTeam, points, removeTeams } from '../support/dristi'
import { logInWithApp, makePerson, removePeople, sql, tag } from '../support/people'
import { address, removeMine } from '../support/registrations'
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

const someTeam = (event: number, name?: string) =>
  makeTeam(event, randomBytes(32).toString('base64url'), name)
const form = (event: number, more = {}) => ({
  requestId: randomUUID(),
  event,
  team: `Late ${tag()}`,
  name: 'Test Leader',
  email: '',
  others: '',
  ...more,
})
const savedCode = (team: string) =>
  sql(`select encode(c.code_hash, 'hex') from private.team_codes c
    join public.teams t on t.id = c.team_id where t.name = '${team}'`)
const hex = (code: string) => Buffer.from(codeHash(code), 'base64url').toString('hex')
const count = (event: number) =>
  Number(sql(`select count(*) from public.teams where event_id = ${event}`))

test('only a maintainer or an admin past the second step changes teams', async () => {
  const { id } = makeArena('ctf')
  const team = someTeam(id)
  const before = savedCode(team.name)
  const work = async () => [
    await addTeam(form(id)),
    await giveNewCode({ requestId: randomUUID(), team: team.id }),
    await blockTeam({ team: team.id, blocked: true }),
  ]
  expect(await refusals(work)).toEqual([])
  expect(count(id)).toBe(1)
  expect(savedCode(team.name)).toBe(before)
  expect(sql(`select blocked from public.teams where id = ${team.id}`)).toBe('f')
  expect(updateTag).not.toHaveBeenCalled()
  await logInAsAdmin()
  expect((await work()).map(({ ok }) => ok)).toEqual([true, true, true])
  expect(updateTag).toHaveBeenCalledWith(tags.dristi())
})

test('a late team gets in after sign-up closed, and the same form twice is one team', async () => {
  const { id } = makeArena('ctf', { teamSize: 3, set: { closed_by_hand: 'true' } })
  const typed = form(id, { email: address('Lead'), others: 'Second Person\nThird Person' })
  const answers = await Promise.all([addTeam(typed), addTeam(typed), addTeam(typed)])
  const codes = answers.map((answer) => (answer.ok ? answer.data.code : answer.problem))
  expect(new Set(codes).size).toBe(1)
  expect(count(id)).toBe(1)
  expect(savedCode(typed.team)).toBe(hex(codes[0]!))
  const [team] = await teamsOf(id)
  expect(team).toMatchObject({ name: typed.team, people: 3, points: 0, blocked: false })
  const { members } = await teamOr404(id, String(team!.id))
  expect(members.map(({ name }) => name)).toEqual(['Test Leader', 'Second Person', 'Third Person'])
  expect(members[0]!.email).toBe(address('lead'))
  // Names are deleted 12 months after the event, and the page still says how many people there were.
  sql(`delete from public.team_members where team_id = ${team!.id}`)
  expect(await teamOr404(id, String(team!.id))).toMatchObject({ people: 3, members: [] })
})

test('says which field is wrong', async () => {
  const { id } = makeArena('ctf', { teamSize: 2 })
  const taken = someTeam(id)
  expect(await addTeam(form(id, { team: taken.name.toUpperCase() }))).toMatchObject({
    fields: { team: expect.stringContaining('has this name') },
  })
  expect(await addTeam(form(id, { others: 'One\nTwo' }))).toMatchObject({
    fields: { others: expect.stringContaining('more people') },
  })
  expect(await addTeam(form(id, { email: 'nothing' }))).toMatchObject({
    fields: { email: expect.any(String) },
  })
  expect(await addTeam(form(999_999_999))).toMatchObject({ problem: 'refused' })
  expect(count(id)).toBe(1)
})

test('a new code replaces the old one, and a lost answer gives the same code again', async () => {
  const { id } = makeArena('ctf')
  const team = someTeam(id)
  const ask = { requestId: randomUUID(), team: team.id }
  const [first, again] = [await giveNewCode(ask), await giveNewCode(ask)]
  expect(first).toEqual(again)
  const code = first.ok ? first.data.code : ''
  expect(savedCode(team.name)).toBe(hex(code))
  const other = await giveNewCode({ ...ask, requestId: randomUUID() })
  expect(other.ok && other.data.code).not.toBe(code)
  expect(savedCode(team.name)).not.toBe(hex(code))
  expect(await giveNewCode({ requestId: randomUUID(), team: 999_999_999 })).toMatchObject({
    problem: 'refused',
  })
  const log = sql(`select string_agg(details::text, ' ') from private.activity
    where action = 'team_code_set' and details ->> 'team' = '${team.id}'`)
  expect(log).toContain(String(team.id))
  expect(log).not.toContain(code)
})

test('a blocked team leaves the board, keeps its points and comes back', async () => {
  const { id } = makeArena('ctf')
  const team = someTeam(id)
  sql(
    `insert into public.score_entries (team_id, points, reason, request_id)
    values (${team.id}, 40, 'Made up', gen_random_uuid())`,
  )
  expect(points(team.id)).toBe(40)
  expect(await blockTeam({ team: team.id, blocked: true })).toMatchObject({ ok: true })
  expect(await teamsOf(id)).toMatchObject([{ blocked: true, place: null }])
  expect(points(team.id)).toBe(0)
  expect(await blockTeam({ team: team.id, blocked: false })).toMatchObject({ ok: true })
  expect(await teamsOf(id)).toMatchObject([{ blocked: false, points: 40, place: 1 }])
  expect(await blockTeam({ team: 999_999_999, blocked: true })).toMatchObject({
    problem: 'refused',
  })
})

test('a team only opens below its own event', async () => {
  const [one, two] = [makeArena('ctf'), makeArena('games')]
  const team = someTeam(one.id)
  await expect(teamOr404(two.id, String(team.id))).rejects.toThrow()
  await expect(teamOr404(one.id, '1 or 1=1')).rejects.toThrow()
})
