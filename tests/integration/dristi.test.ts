import { browser } from '../support/request'
import { randomBytes, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from 'vitest'
import { enterCode, forgetTeam, registerTeam, submitFlag } from '@/features/dristi/actions'
import { codeHash, flagHash, newTeamCode } from '@/features/dristi/secrets'
import { isHuman } from '@/lib/turnstile'
import {
  makeChallenge,
  makeTeam,
  makeTeamEvent as makeAnyTeamEvent,
  points,
  removeTeams,
  setFlag,
} from '../support/dristi'
import { address, removeMine } from '../support/registrations'
import { openManyConnections, triedBefore } from '../support/server'
import { sql, tag } from '../support/sql'

vi.mock('@/lib/turnstile', () => ({ isHuman: vi.fn(async () => true) }))
/** The events of the festival we show, instead of the made-up one that everyone shares. */
const shown = vi.hoisted((): { id: number }[] => [])
vi.mock('@/features/dristi/queries', () => ({
  currentFestival: async () => ({ arenas: shown }),
  ownHackathons: async () => [],
}))
function makeTeamEvent(...values: Parameters<typeof makeAnyTeamEvent>) {
  const event = makeAnyTeamEvent(...values)
  shown.push({ id: event.id })
  return event
}

const logged: unknown[][] = []
beforeAll(() => {
  openManyConnections()
  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const)
    vi.spyOn(console, level).mockImplementation((...words) => void logged.push(words))
})
const newDevice = () => browser.cookies.clear()
beforeEach(() => {
  newDevice()
  browser.address = `2001:db8:${randomBytes(6).toString('hex').match(/.{4}/g)?.join(':')}`
})
afterAll(() => {
  removeTeams()
  removeMine()
})

const form = (event: string, more = {}): Parameters<typeof registerTeam>[0] => ({
  requestId: randomUUID(),
  event,
  team: `Team ${tag()}`,
  name: 'Test Leader',
  email: address(),
  others: 'Second Person\nThird Person',
  rules: true,
  ...more,
})
const code = () => newTeamCode(randomUUID())

describe('registering a team', () => {
  test('gives one code, saves only its hash and remembers the team on this device', async () => {
    const event = makeTeamEvent()
    const answer = await registerTeam(form(event.slug, { team: '  Null   Pointers ' }))
    if (!answer.ok) throw new Error(answer.message)
    expect(answer.data.team.name).toBe('Null Pointers')
    expect(answer.data.code).toMatch(/^[0-9A-HJKMNP-TV-Z]{4}(-[0-9A-HJKMNP-TV-Z]{4}){2}$/)
    const rows =
      sql(`select people, (select count(*) from public.team_members m where m.team_id = t.id),
      (select count(*) from public.team_members m where m.team_id = t.id and email is not null),
      (select encode(code_hash, 'hex') from private.team_codes c where c.team_id = t.id)
      from public.teams t where event_id = ${event.id}`)
    const hash = Buffer.from(codeHash(answer.data.code), 'base64url').toString('hex')
    expect(rows).toBe(`3|3|1|${hash}`)
    const cookies = [...browser.cookies.values()]
    expect(cookies).toEqual([codeHash(answer.data.code)])
    expect(cookies.join()).not.toContain(answer.data.code)
  })

  test('sending the same form again brings the same code and no second team', async () => {
    const event = makeTeamEvent('ctf', { seats: 1 })
    const values = form(event.slug)
    const answers = await Promise.all([1, 2, 3].map(() => registerTeam(values)))
    const codes = answers.map((answer) => answer.ok && answer.data.code)
    expect(new Set(codes).size).toBe(1)
    expect(codes[0]).toBeTruthy()
    expect(sql(`select count(*) from public.teams where event_id = ${event.id}`)).toBe('1')
    expect((await registerTeam(form(event.slug))).ok).toBe(false)
  })

  test('a name that is taken is marked on its field', async () => {
    const event = makeTeamEvent()
    await registerTeam(form(event.slug, { team: 'Byte Me' }))
    const answer = await registerTeam(form(event.slug, { team: 'byte me' }))
    expect(answer).toMatchObject({ ok: false, fields: { team: expect.stringContaining('taken') } })
  })

  test.each([
    ['no team name', { team: ' ' }, 'team'],
    ['a team name of 41 letters', { team: 'x'.repeat(41) }, 'team'],
    ['no leader', { name: '' }, 'name'],
    ['a wrong email', { email: 'nobody' }, 'email'],
    ['nobody read the rules', { rules: false }, 'rules'],
    ['too many people', { others: 'A\nB\nC\nD\nE\nF\nG\nH\nI\nJ' }, 'others'],
    ['a link instead of a person', { others: 'www.example.com' }, 'others'],
  ])('refuses %s', async (_, wrong, field) => {
    const answer = await registerTeam(form(makeTeamEvent().slug, wrong))
    expect(answer).toMatchObject({ ok: false, problem: 'invalid' })
    expect(Object.keys((!answer.ok && answer.fields) || {})).toEqual([field])
  })

  test.each([
    ['has started', { starts_at: `now() - interval '1 minute'` }],
    ['is not open yet', { opens_at: `now() + interval '1 day'` }],
    ['was closed by hand', { closed_by_hand: 'true' }],
    ['is no team event', { kind: `'talk'` }],
    ['is a draft', { state: `'draft'` }],
  ])('refuses an event that %s', async (_, set) => {
    const answer = await registerTeam(form(makeTeamEvent('ctf', { set }).slug))
    expect(answer).toMatchObject({ ok: false, problem: 'refused' })
  })

  test('a whole lab behind one address registers in the same minute', async () => {
    const event = makeTeamEvent()
    const answers = await Promise.all(
      Array.from({ length: 80 }, () => registerTeam(form(event.slug))),
    )
    expect(answers.filter(({ ok }) => !ok)).toEqual([])
  }, 30_000)

  test('one email registers at most three teams in a minute', async () => {
    const event = makeTeamEvent()
    const email = address()
    triedBefore(`team.register:email:${email}`, 3, 60)
    expect(await registerTeam(form(event.slug, { email }))).toMatchObject({ problem: 'too_many' })
  })
})

describe('entering a code', () => {
  test('works however it is typed, once for each device', async () => {
    const event = makeTeamEvent()
    const plain = code()
    const team = makeTeam(event.id, codeHash(plain))
    for (const typed of [plain, plain.toLowerCase(), ` ${plain.replaceAll('-', ' ')} `]) {
      newDevice()
      const answer = await enterCode({ code: typed.replaceAll('0', 'o').replaceAll('1', 'l') })
      expect(answer).toMatchObject({ ok: true, data: { team: { id: team.id, name: team.name } } })
      expect([...browser.cookies.values()]).toEqual([codeHash(plain)])
    }
  })

  test('the tenth wrong code is the last one of this device', async () => {
    const event = makeTeamEvent()
    const right = code()
    makeTeam(event.id, codeHash(right))
    for (let tries = 1; tries <= 10; tries++) {
      expect(await enterCode({ code: code() })).toMatchObject({ problem: 'refused' })
    }
    expect(await enterCode({ code: code() })).toMatchObject({ problem: 'too_many' })
    expect(await enterCode({ code: right })).toMatchObject({ problem: 'too_many' })
    newDevice()
    expect(await enterCode({ code: right })).toMatchObject({ ok: true })
  })

  test('an empty device cookie does not make strangers share one counter', async () => {
    browser.cookies.set('dristi-device', '')
    expect(await enterCode({ code: code() })).toMatchObject({ problem: 'refused' })
    expect(browser.cookies.get('dristi-device')).toBeTruthy()
  })

  test('one address has far more tries, so one player cannot stop a whole campus', async () => {
    const key = `team.code:address:${browser.address}`
    triedBefore(key, 2_999, 600)
    expect(await enterCode({ code: code() })).toMatchObject({ problem: 'refused' })
    newDevice()
    expect(await enterCode({ code: code() })).toMatchObject({ problem: 'too_many' })
  })

  test('a code of an older festival says so, and is not remembered', async () => {
    const old = code()
    makeTeam(makeAnyTeamEvent().id, codeHash(old))
    const words = { ok: false, fields: { code: 'This code is from an earlier Dristi.' } }
    for (let tries = 0; tries < 12; tries++)
      expect(await enterCode({ code: old })).toMatchObject(words)
    expect(browser.cookies.get('dristi-ctf')).toBeUndefined()
  })

  test('150 right codes from one lab use up nothing', async () => {
    const event = makeTeamEvent()
    const right = code()
    makeTeam(event.id, codeHash(right))
    for (let round = 0; round < 10; round++) {
      const answers = await Promise.all(
        Array.from({ length: 15 }, () => {
          newDevice()
          return enterCode({ code: right })
        }),
      )
      expect(answers.every(({ ok }) => ok)).toBe(true)
    }
  }, 30_000)

  test('a blocked team is unknown', async () => {
    const event = makeTeamEvent()
    const right = code()
    const { id } = makeTeam(event.id, codeHash(right))
    sql(`update public.teams set blocked = true where id = ${id}`)
    expect(await enterCode({ code: right })).toMatchObject({ problem: 'refused' })
  })

  test('this device can forget the team', async () => {
    const event = makeTeamEvent()
    const right = code()
    makeTeam(event.id, codeHash(right))
    await enterCode({ code: right })
    expect(browser.cookies.size).toBe(1)
    expect(await forgetTeam({ arena: 'ctf' })).toMatchObject({ ok: true })
    expect(browser.cookies.get('dristi-ctf')).toBeFalsy()
  })
})

describe('sending a flag', () => {
  const flag = `KEC{${randomBytes(9).toString('hex')}}`
  function playing() {
    const event = makeTeamEvent('ctf', { set: { starts_at: `now() - interval '1 hour'` } })
    const challenge = makeChallenge(event.id)
    setFlag(challenge.id, flagHash(challenge.id, flag))
    const right = code()
    const team = makeTeam(event.id, codeHash(right))
    return { event, challenge: challenge.id, team, code: right }
  }

  test('the same right flag 50 times at once gives the points once', async () => {
    const { challenge, team, code } = playing()
    await enterCode({ code })
    const answers = await Promise.all(
      Array.from({ length: 50 }, () => submitFlag({ challenge, flag: ` ${flag} `, code: '' })),
    )
    const results = answers.map((answer) => (answer.ok ? answer.data.result : answer.problem))
    expect(results.filter((result) => result === 'solved')).toHaveLength(1)
    expect(results.filter((result) => result === 'already')).toHaveLength(49)
    expect(points(team.id)).toBe(100)
    const solved = answers.find((answer) => answer.ok && answer.data.result === 'solved')
    expect(solved).toMatchObject({ data: { total: 100, place: 1 } })
  }, 30_000)

  test('the field for a code next to a flag counts wrong codes as well', async () => {
    const { challenge, code: right } = playing()
    for (let tries = 1; tries <= 10; tries++) {
      expect(await submitFlag({ challenge, flag, code: code() })).toMatchObject({
        problem: 'refused',
        fields: { code: expect.any(String) },
      })
    }
    const late = { problem: 'too_many' }
    expect(await submitFlag({ challenge, flag, code: right })).toMatchObject(late)
    expect(await enterCode({ code: right })).toMatchObject(late)
  })

  test('after an organizer took the points back, the flag says so and counts no more', async () => {
    const { challenge, team, code } = playing()
    await submitFlag({ challenge, flag, code })
    sql(`insert into public.score_entries (team_id, points, reason, request_id, reverses_id)
      select team_id, -points, 'Undo', gen_random_uuid(), id from public.score_entries where team_id = ${team.id}`)
    expect(await submitFlag({ challenge, flag, code: '' })).toMatchObject({
      data: { result: 'taken_back' },
    })
    expect(points(team.id)).toBe(0)
  })

  test('a wrong flag is refused, and is in no answer and no log', async () => {
    const { challenge, code } = playing()
    await enterCode({ code })
    const secret = `KEC{wrong-${tag()}}`
    const answer = await submitFlag({ challenge, flag: secret, code: '' })
    expect(answer).toMatchObject({ ok: false, fields: { flag: expect.any(String) } })
    expect(JSON.stringify([answer, logged])).not.toContain(secret)
    const tables = sql(
      `select string_agg(a::text, ' ') from private.flag_attempts a where challenge_id = ${challenge}`,
    )
    expect(tables).not.toContain(secret)
  })

  test('a team tries six times a minute, and another team is not slowed down', async () => {
    const { event, challenge, code: first } = playing()
    await enterCode({ code: first })
    for (let tries = 0; tries < 6; tries++) {
      expect(await submitFlag({ challenge, flag: 'KEC{no}', code: '' })).toMatchObject({
        problem: 'refused',
      })
    }
    expect(await submitFlag({ challenge, flag, code: '' })).toMatchObject({ problem: 'too_many' })
    const second = code()
    makeTeam(event.id, codeHash(second))
    newDevice()
    expect(await submitFlag({ challenge, flag, code: second })).toMatchObject({
      data: { result: 'solved', place: 1 },
    })
    expect(browser.cookies.size).toBe(1)
  })

  test('a made-up cookie is no team, and a code of another event is refused', async () => {
    const { challenge } = playing()
    browser.cookies.set('dristi-ctf', randomBytes(32).toString('base64url'))
    expect(await submitFlag({ challenge, flag, code: '' })).toMatchObject({
      data: { result: 'no_team' },
    })
    expect(browser.cookies.get('dristi-ctf')).toBeFalsy()
    const other = playing()
    await enterCode({ code: other.code })
    expect(await submitFlag({ challenge, flag, code: '' })).toMatchObject({ problem: 'refused' })
  })

  test('without a team it asks for the code', async () => {
    const { challenge } = playing()
    expect(await submitFlag({ challenge, flag, code: '' })).toMatchObject({
      data: { result: 'no_team' },
    })
  })

  test('after the end nothing counts', async () => {
    const { event, team, code } = playing()
    const late = makeChallenge(event.id, { closes: '-1 minute' })
    setFlag(late.id, flagHash(late.id, flag))
    await enterCode({ code })
    expect(await submitFlag({ challenge: late.id, flag, code: '' })).toMatchObject({
      data: { result: 'closed' },
    })
    expect(points(team.id)).toBe(0)
  })

  test('600 flags in a minute from one campus still pass', async () => {
    const { challenge, code } = playing()
    await enterCode({ code })
    triedBefore(`flag.send:any:${browser.address}`, 1200, 60)
    expect(await submitFlag({ challenge, flag, code: '' })).toMatchObject({
      data: { result: 'solved' },
    })
  })
})

test('a bot gets nowhere, whatever it sends', async () => {
  const event = makeTeamEvent()
  vi.mocked(isHuman).mockResolvedValue(false)
  const answers = await Promise.all([
    registerTeam(form(event.slug)),
    enterCode({ code: code() }),
    submitFlag({ challenge: 1, flag: 'KEC{a}', code: '' }),
  ])
  vi.mocked(isHuman).mockResolvedValue(true)
  expect(answers.map((answer) => !answer.ok && answer.problem)).toEqual(Array(3).fill('refused'))
  expect(sql(`select count(*) from public.teams where event_id = ${event.id}`)).toBe('0')
})

test('nothing was written to the log', () => expect(logged).toEqual([]))
