import { beforeAll, describe, expect, onTestFinished, test, vi } from 'vitest'
import { GET } from '@/app/api/live/[board]/route'
import type { CtfBoard, Overview } from '@/features/dristi/board'
import { challengeBySlug, currentFestival } from '@/features/dristi/queries'
import { publicDb } from '@/lib/db/public'
import { festivalEvent, makeChallenge, removeFromFestival } from '../support/dristi'
import { openManyConnections } from '../support/server'
import { sql } from '../support/sql'

beforeAll(openManyConnections)

const ask = (board: string) =>
  GET(new Request(`http://localhost/api/live/${board}`), { params: Promise.resolve({ board }) })

describe('a live board', () => {
  test.each(['overview', 'hackathon', 'ctf', 'games'])(
    '%s is the same for everyone',
    async (name) => {
      const answer = await ask(name)
      expect(answer.status).toBe(200)
      const rules = answer.headers.get('Cache-Control')
      expect(rules).toContain('public, max-age=0, s-maxage=15')
      expect(answer.headers.has('Set-Cookie')).toBe(false)
      const { at } = await answer.json()
      expect(Math.abs(Date.now() - Date.parse(at))).toBeLessThan(5_000)
    },
  )

  test('of another name does not exist, whatever is in the name', async () => {
    for (const name of ['teams', '', '__proto__', "ctf'--", 'CTF'])
      expect((await ask(name)).status).toBe(404)
  })

  test('has one address, so nobody gets past the shared answer to the database', async () => {
    const rpc = vi.spyOn(publicDb, 'rpc')
    const answer = await GET(new Request('http://localhost/api/live/ctf?x=1'), {
      params: Promise.resolve({ board: 'ctf' }),
    })
    expect(answer.status).toBe(404)
    expect(rpc).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  test('tells no member, no email and no flag', async () => {
    const all = (await Promise.all(['overview', 'hackathon', 'ctf', 'games'].map(ask))).map((a) =>
      a.text(),
    )
    const text = (await Promise.all(all)).join()
    expect(text).not.toMatch(/@|hash|email|author|team_members|"code/)
  })

  test('shows no challenge before it opens', async () => {
    const event = festivalEvent('dristi-ctf')
    const open = makeChallenge(event)
    const later = makeChallenge(event, { opens: '30 minutes' })
    onTestFinished(() => removeFromFestival([], [open.id, later.id]))
    const { challenges }: CtfBoard = await (await ask('ctf')).json()
    const slugs = challenges.map(({ slug }) => slug)
    expect(slugs).toContain(open.slug)
    expect(slugs).not.toContain(later.slug)
    expect(await challengeBySlug(later.slug)).toBeNull()
    expect(await challengeBySlug(open.slug)).toMatchObject({ id: open.id })
  })

  test('the first page gets the first five of each event', async () => {
    const board: Overview = await (await ask('overview')).json()
    expect(board.ctf.length).toBe(5)
    expect(board.ctf.map(({ place }) => place)).toEqual([1, 2, 3, 4, 5])
    expect(Object.keys(board.hackathon[0]!)).toEqual(['id', 'name', 'points', 'place', 'detail'])
  })

  test('says so when the database is off, and nobody keeps that answer', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(publicDb, 'rpc').mockResolvedValue({
      error: { code: 'XX', message: 'off' },
      data: null,
    } as never)
    const answer = await ask('ctf')
    vi.restoreAllMocks()
    expect(answer.status).toBe(503)
    expect(answer.headers.get('Cache-Control')).toBe('no-store')
  })
})

test('the festival knows its events in the order of the days, and counts teams', async () => {
  const festival = await currentFestival()
  expect(festival?.event.slug).toBe('dristi')
  expect(festival?.arenas.map(({ arena }) => arena)).toEqual(['hackathon', 'ctf', 'games'])
  const teams = Number(
    sql(`select count(*) from public.teams t join public.events e on e.id = t.event_id
      where e.slug = 'dristi-ctf' and not blocked`),
  )
  expect(festival?.arenas[1]?.registration.seatsTaken).toBe(teams)
})
