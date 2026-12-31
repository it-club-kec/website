import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { connectOwnRepository, enterCode, registerTeam } from '@/features/dristi/actions'
import type { HackathonBoard } from '@/features/dristi/board'
import { ownHackathons, readBoard } from '@/features/dristi/queries'
import { codeHash, newTeamCode } from '@/features/dristi/secrets'
import { endOwn, planOwn } from '@/features/scores/own-actions'
import { connectRepository } from '@/features/scores/points-actions'
import { teamsOf } from '@/features/scores/teams'
import { lookAtRepositories } from '@/lib/jobs/github'
import { makeArena } from '../support/arenas'
import { makeTeam, makeTeamEvent, removeTeams } from '../support/dristi'
import { logInWithApp, makePerson, removePeople } from '../support/people'
import { address, makePlace, mine, removeMine } from '../support/registrations'
import { browser } from '../support/request'
import { logInAsAdmin, refusals } from '../support/scores'
import { openManyConnections } from '../support/server'
import { sql, tag } from '../support/sql'

vi.mock('@/lib/turnstile', () => ({ isHuman: vi.fn(async () => true) }))

type Commit = { sha: string; commit: { message: string; committer: { date: string } } }
/** What GitHub has, by the name of the repository. */
const gitHub = new Map<string, { id: number; private?: boolean; commits: Commit[] }>()
const asked: string[] = []
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
const commit = (message: string, date = ago(1)): Commit => ({
  sha: randomBytes(20).toString('hex'),
  commit: { message, committer: { date } },
})

const maintainer = await makePerson('maintainer')
beforeAll(() => {
  openManyConnections()
  const real = globalThis.fetch
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : String(input))
    if (url.host !== 'api.github.com') return real(input, init)
    asked.push(url.pathname)
    const [, , owner, name, what] = url.pathname.split('/')
    const found = gitHub.get(`${owner}/${name}`)
    if (!found) return Response.json({}, { status: 404 })
    if (what !== 'commits') return Response.json({ id: found.id, private: found.private ?? false })
    if (found.commits.length === 0) return Response.json({}, { status: 409 })
    const etag = `"${found.commits.length}"`
    if (new Headers(init?.headers).get('if-none-match') === etag)
      return new Response(null, { status: 304 })
    const page = Number(url.searchParams.get('page'))
    return Response.json(found.commits.slice((page - 1) * 100, page * 100), { headers: { etag } })
  })
})
beforeEach(async () => {
  browser.cookies.clear()
  browser.address = `2001:db8:${randomBytes(6).toString('hex').match(/.{4}/g)?.join(':')}`
  asked.length = 0
  await logInWithApp(maintainer)
})
afterAll(() => {
  removeTeams()
  removeMine()
  removePeople()
})

const on = { starts_at: `now() - interval '1 hour'`, ends_at: `now() + interval '5 hours'` }
async function hackathon(
  set: Record<string, string> = {},
  scoring: 'commits' | 'points' = 'commits',
) {
  const event = makeTeamEvent('hackathon', { set })
  expect(await planOwn({ event: event.id, teamSize: '3', scoring })).toMatchObject({ ok: true })
  return event
}
function team(event: number) {
  const code = newTeamCode(randomUUID())
  return { ...makeTeam(event, codeHash(code)), code }
}
function repository(commits: Commit[] = [], more = {}) {
  const name = `${mine}/${tag()}`
  gitHub.set(name, { id: 1e12 + Math.floor(Math.random() * 1e12), commits, ...more })
  return name
}
/** Everything is due at once, also what was looked at a moment ago. Without a token it is one at a time. */
async function look() {
  sql(`update private.repository_looks set looked_at = now() - interval '2 minutes'`)
  while ((await lookAtRepositories()) > 0);
}
const boardOf = async (slug: string) => (await readBoard(`own-${slug}`)) as HackathonBoard

test('only people with the right for scores let teams sign up, and only for a free hackathon', async () => {
  const { id } = makeTeamEvent('hackathon')
  const plan = (event = id) => planOwn({ event, teamSize: '4', scoring: 'commits' })
  expect(await refusals(async () => [await plan()])).toEqual([])
  await logInAsAdmin()
  expect(await plan()).toMatchObject({ ok: true })
  expect(await plan()).toMatchObject({ ok: true })
  expect(await plan(makeTeamEvent('ctf').id)).toMatchObject({
    fields: { event: expect.any(String) },
  })
  expect(await plan(makeArena('hackathon').id)).toMatchObject({
    fields: { event: expect.stringContaining('Dristi') },
  })
  const full = makeTeamEvent('hackathon')
  makePlace(full.id)
  sql(`update public.event_seats set taken = 1 where event_id = ${full.id}`)
  expect(await plan(full.id)).toMatchObject({
    fields: { event: expect.stringContaining('one by one') },
  })
})

test('it ends only while no team signed up, and then the way to score stays too', async () => {
  const event = await hackathon()
  expect(await endOwn({ event: event.id })).toMatchObject({ ok: true })
  await planOwn({ event: event.id, teamSize: '3', scoring: 'commits' })
  team(event.id)
  expect(await endOwn({ event: event.id })).toMatchObject({ ok: false })
  expect(await planOwn({ event: event.id, teamSize: '3', scoring: 'points' })).toMatchObject({
    fields: { scoring: expect.any(String) },
  })
  expect(await planOwn({ event: event.id, teamSize: '5', scoring: 'commits' })).toMatchObject({
    ok: true,
  })
})

test('a team registers, gets a code, and nothing of it is about Dristi', async () => {
  const event = await hackathon()
  const answer = await registerTeam({
    requestId: randomUUID(),
    event: event.slug,
    team: `Team ${tag()}`,
    name: 'Test Leader',
    email: address(),
    others: 'Second Person\nThird Person',
    rules: true,
  })
  if (!answer.ok) throw new Error(answer.message)
  expect(answer.data.team.board).toBe(`/events/${event.slug}/board`)
  expect([...browser.cookies.keys()].filter((name) => name.startsWith('dristi-'))).toEqual([])
  expect(await enterCode({ code: answer.data.code })).toMatchObject({ ok: true })
  const mineIs = (await ownHackathons()).find(({ slug }) => slug === event.slug)
  expect(mineIs).toMatchObject({ isOwn: true, isByCommits: true, teamSize: 3 })
  expect(mineIs?.registration.seatsTaken).toBe(1)
})

test('a team adds its repository, and the most commits win', async () => {
  const event = await hackathon(on)
  const [one, two, idle] = [team(event.id), team(event.id), team(event.id)]
  const first = repository([commit('Late'), commit('Second', ago(10)), commit('Before', ago(90))])
  const second = repository([commit('Only one', ago(20))])
  const add = (code: string, name: string) =>
    connectOwnRepository({ event: event.slug, code, repository: `https://github.com/${name}` })
  expect(await add(one.code, first)).toMatchObject({ ok: true, data: { repository: first } })
  expect(await add(two.code, second)).toMatchObject({ ok: true })
  await look()
  const board = await boardOf(event.slug)
  expect(board.scoring).toBe('commits')
  expect(board.teams.map(({ id, points, place }) => [id, points, place])).toEqual([
    [one.id, 2, 1],
    [two.id, 1, 2],
    [idle.id, 0, 3],
  ])
  expect(board.latest.map(({ message }) => message)).toEqual(['Late', 'Second', 'Only one'])

  expect((await teamsOf(event.id, true)).find(({ id }) => id === one.id)).toMatchObject({
    points: 2,
    place: 1,
  })

  // Nothing new: the same count, and GitHub is asked only once for it.
  asked.length = 0
  await look()
  expect(asked.filter((path) => path.startsWith(`/repos/${first}`))).toHaveLength(1)
  expect((await boardOf(event.slug)).commits).toBe(3)

  gitHub.get(second)!.commits.unshift(commit('More'), commit('Even more'))
  await look()
  expect((await boardOf(event.slug)).teams[0]).toMatchObject({ id: two.id, points: 3 })
})

test('more commits than one page of GitHub holds are all counted', async () => {
  const event = await hackathon(on)
  const { code } = team(event.id)
  const name = repository(Array.from({ length: 130 }, (_, index) => commit(`Step ${index}`)))
  await connectOwnRepository({ event: event.slug, code, repository: name })
  await look()
  expect((await boardOf(event.slug)).commits).toBe(130)
})

test('another repository starts at zero, so nobody adds up several', async () => {
  const event = await hackathon(on)
  const { id, code } = team(event.id)
  const [old, next] = [repository([commit('a'), commit('b')]), repository([commit('c')])]
  await connectOwnRepository({ event: event.slug, code, repository: old })
  await look()
  expect(await connectRepository({ team: id, repository: next })).toMatchObject({ ok: true })
  expect((await boardOf(event.slug)).commits).toBe(0)
  await look()
  expect((await boardOf(event.slug)).commits).toBe(1)
})

test('refuses a private or taken repository, a wrong code, another event and the wrong time', async () => {
  const [event, other, later, over] = [
    await hackathon(on),
    await hackathon(on),
    await hackathon(),
    await hackathon({
      starts_at: `now() - interval '5 hours'`,
      ends_at: `now() - interval '1 hour'`,
    }),
  ]
  const [one, two] = [team(event.id), team(event.id)]
  const add = (slug: string, code: string, name: string) =>
    connectOwnRepository({ event: slug, code, repository: name })
  const good = repository()
  const hint = { fields: { repository: expect.any(String) } }
  expect(await add(event.slug, one.code, `${mine}/nothing`)).toMatchObject(hint)
  expect(await add(event.slug, one.code, repository([], { private: true }))).toMatchObject(hint)
  expect(await add(event.slug, one.code, `${mine}/..`)).toMatchObject(hint)
  expect(await add(other.slug, one.code, good)).toMatchObject({
    fields: { code: expect.any(String) },
  })
  expect(await add(event.slug, newTeamCode(randomUUID()), good)).toMatchObject({ ok: false })
  expect(await add(later.slug, team(later.id).code, good)).toMatchObject({
    message: expect.stringContaining('not started'),
  })
  expect(await add(over.slug, team(over.id).code, good)).toMatchObject({
    message: expect.stringContaining('over'),
  })
  expect(await add(event.slug, one.code, good)).toMatchObject({ ok: true })
  expect(
    await add(event.slug, two.code, good.toUpperCase().replace(mine.toUpperCase(), mine)),
  ).toMatchObject({
    ok: false,
  })
})

test('a blocked team, a draft and a made-up address show nothing', async () => {
  const event = await hackathon(on)
  const { id, code } = team(event.id)
  await connectOwnRepository({ event: event.slug, code, repository: repository([commit('x')]) })
  await look()
  sql(`update public.teams set blocked = true where id = ${id}`)
  expect(await boardOf(event.slug)).toMatchObject({ teams: [], commits: 0, latest: [] })
  expect(await readBoard('own-nothing-here')).toBeUndefined()
  sql(`update public.events set state = 'draft' where id = ${event.id}`)
  expect(await readBoard(`own-${event.slug}`)).toBeUndefined()
})

test('judges give the points when commits do not count', async () => {
  const event = await hackathon(on, 'points')
  const { id, code } = team(event.id)
  expect(
    await connectOwnRepository({ event: event.slug, code, repository: repository() }),
  ).toMatchObject({ ok: false })
  sql(
    `insert into public.score_entries (team_id, points, reason, request_id) values (${id}, 40, 'Idea', gen_random_uuid())`,
  )
  expect((await boardOf(event.slug)).teams[0]).toMatchObject({ points: 40, place: 1 })
})
