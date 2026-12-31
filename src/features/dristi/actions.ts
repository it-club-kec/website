'use server'

import { randomUUID } from 'node:crypto'
import { cookies } from 'next/headers'
import { addFromTick } from '@/features/contacts/add-from-tick'
import { publicAction, type AdminDb } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { env } from '@/lib/env'
import { isPublicRepository } from '@/lib/jobs/github'
import { keyedHash } from '@/lib/hash'
import { brokenLimit, visitorAddress } from '@/lib/limits'
import { addressesOf, arenaNames, isArena, type Arena, type Team } from './arena'
import { currentFestival, ownHackathons } from './queries'
import {
  enterCodeSchema,
  flagSchema,
  forgetTeamSchema,
  ownRepositorySchema,
  registerTeamSchema,
} from './schema'
import { asBytes, codeHash, flagHash, newTeamCode } from './secrets'

const cookieFor = (arena: Arena) => `dristi-${arena}`
const deviceCookie = 'dristi-device'
const settings = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.NEXT_PUBLIC_SITE_URL.startsWith('https:'),
  path: '/dristi',
  maxAge: 60 * 24 * 60 * 60,
} as const

const remember = async (arena: Arena, hash: string) =>
  void (await cookies()).set(cookieFor(arena), hash, settings)
const forget = async (arena: Arena) =>
  void (await cookies()).delete({ name: cookieFor(arena), path: settings.path })

async function teamOf(db: AdminDb, hash: string): Promise<Team | null> {
  const [row] = must(await db.rpc('team_by_code', { p_code_hash: asBytes(hash) }))
  if (!row || !isArena(row.arena)) return null
  const own = await ownOf(row.event_id)
  const { board } = addressesOf(own ?? { arena: row.arena, slug: '' })
  return { id: row.team_id, name: row.name, event: row.event_id, arena: row.arena, board }
}
const ownOf = async (event: number) => (await ownHackathons()).find(({ id }) => id === event)

const window = 10 * 60

/**
 * Only wrong codes count: a right one gives its try back, because a whole lab can share one address.
 * For the same reason an address has many tries. Nobody guesses one of 2^60 codes with them.
 * Every way to send a typed code goes through here.
 */
async function openWith(db: AdminDb, code: string): Promise<Team> {
  const store = await cookies()
  const known = store.get(deviceCookie)?.value
  const device = known || randomUUID()
  const limits = [
    { key: `team.code:device:${device}`, max: 10, seconds: window },
    { key: `team.code:address:${await visitorAddress()}`, max: 3000, seconds: window },
  ]
  if (await brokenLimit(limits)) {
    throw new ActionProblem('too_many', 'Too many wrong codes. Try again in 10 minutes.')
  }
  const hash = codeHash(code)
  const team = await teamOf(db, hash)
  if (!team) {
    if (!known) store.set(deviceCookie, device, { ...settings, maxAge: window })
    throw new ActionProblem('refused', 'We do not know this code.', {
      code: 'We do not know this code. Check each letter.',
    })
  }
  const keys = limits.map(({ key }) => keyedHash('limit', key))
  must(await db.rpc('team_tries_back', { p_keys: keys, p_seconds: window }))
  if (await ownOf(team.event)) return team
  const festival = await currentFestival()
  if (!festival?.arenas.some(({ id }) => id === team.event)) {
    throw new ActionProblem('refused', 'Use the code of this Dristi.', {
      code: 'This code is from an earlier Dristi.',
    })
  }
  await remember(team.arena, hash)
  return team
}

export const registerTeam = publicAction({
  name: 'team.register',
  input: registerTeamSchema,
  limits: ({ email }, address) => [
    { key: `email:${email}`, max: 3, seconds: 60 },
    { key: `minute:${address}`, max: 200, seconds: 60 },
    { key: `hour:${address}`, max: 1000, seconds: 60 * 60 },
  ],
  run: async ({ values, db }): Promise<{ code: string; team: Team }> => {
    const { requestId, event, team: name, name: leader, email, others } = values
    const code = newTeamCode(requestId, event, name, leader, email, ...others)
    const hash = codeHash(code)
    const answer = must(
      await db.rpc('team_register', {
        p_event_slug: event,
        p_name: name,
        p_members: [{ name: leader, email }, ...others.map((other) => ({ name: other }))],
        p_code_hash: asBytes(hash),
      }),
    )
    if (answer !== 'saved') throw registerProblem(answer)
    const team = await teamOf(db, hash)
    if (!team) throw new ActionProblem('refused', 'This team is not in the event any more.')
    const own = await ownOf(team.event)
    if (!own) await remember(team.arena, hash)
    await addFromTick(
      db,
      { ...values, name: leader },
      { source: 'event', note: own?.title ?? `Dristi, ${arenaNames[team.arena]}` },
    )
    return { code, team }
  },
})

function registerProblem(answer: string) {
  switch (answer) {
    case 'name_taken':
      return new ActionProblem('refused', 'Change the team name and send it again.', {
        team: 'This name is taken. Choose another one.',
      })
    case 'bad_members':
      return new ActionProblem('refused', 'Check the people in your team.', {
        others: 'These are more people than one team can have in this event.',
      })
    case 'full':
      return new ActionProblem('refused', 'All places are taken. No more teams can register.')
    case 'not_open':
      return new ActionProblem('refused', 'Registration is not open yet.')
    case 'closed':
      return new ActionProblem('refused', 'Registration for this event is closed.')
    default:
      return new ActionProblem('refused', 'This event is not on the site any more.')
  }
}

export const enterCode = publicAction({
  name: 'team.enter',
  input: enterCodeSchema,
  // `openWith` counts, because a right code must not.
  limits: () => [],
  loose: 3000,
  run: async ({ values, db }): Promise<{ team: Team }> => ({
    team: await openWith(db, values.code),
  }),
})

export const forgetTeam = publicAction({
  name: 'team.forget',
  input: forgetTeamSchema,
  askHuman: false,
  limits: () => [],
  run: async ({ values }) => {
    await forget(values.arena)
    return { arena: values.arena }
  },
})

const notHere = {
  not_here: 'The board of this event does not count commits.',
  not_started: 'The hackathon has not started yet. Come back when it does.',
  over: 'The hackathon is over. Repositories cannot change any more.',
}

/** For a hackathon outside Dristi. The code proves that somebody is in the team. */
export const connectOwnRepository = publicAction({
  name: 'team.repository',
  input: ownRepositorySchema,
  limits: (_, address) => [{ key: `minute:${address}`, max: 60, seconds: 60 }],
  run: async ({ values: { event, code, repository }, db }) => {
    const team = await openWith(db, code)
    const own = await ownOf(team.event)
    if (own?.slug !== event) {
      throw new ActionProblem('refused', 'Use the code that you got for this hackathon.', {
        code: 'This code is for another event.',
      })
    }
    if ((await isPublicRepository(repository)) === 'no') {
      throw new ActionProblem('refused', 'We cannot see this repository.', {
        repository: 'Check the link, and make the repository public on GitHub.',
      })
    }
    const answer = must(
      await db.rpc('team_repository', {
        p_code_hash: asBytes(codeHash(code)),
        p_full_name: repository,
      }),
    )
    if (answer === 'taken') {
      throw new ActionProblem('refused', 'Use a repository of your own.', {
        repository: 'Another team has this repository already.',
      })
    }
    if (answer !== 'saved') {
      throw new ActionProblem(
        'refused',
        notHere[answer as keyof typeof notHere] ?? 'We do not know this team any more.',
      )
    }
    return { team: team.name, repository }
  },
})

export type FlagAnswer =
  | { result: 'solved'; team: Team; total: number; place: number }
  | { result: 'already' | 'taken_back' | 'closed'; team: Team }
  /** This device has no team, or its team was blocked or got a new code. */
  | { result: 'no_team' }

export const submitFlag = publicAction({
  name: 'flag.send',
  input: flagSchema,
  // The limits of a team are in `flag_submit`, in the same transaction as the points.
  limits: () => [],
  loose: 3000,
  run: async ({ values: { challenge, flag, code }, db }): Promise<FlagAnswer> => {
    const typed = code ? await openWith(db, code) : null
    const hash = code ? codeHash(code) : (await cookies()).get(cookieFor('ctf'))?.value
    const team = typed ?? (hash ? await teamOf(db, hash) : null)
    if (!hash || !team) {
      if (hash) await forget('ctf')
      return { result: 'no_team' }
    }
    const answer = must(
      await db.rpc('flag_submit', {
        p_code_hash: asBytes(hash),
        p_challenge: challenge,
        p_flag_hash: asBytes(flagHash(challenge, flag)),
      }),
    )
    switch (answer) {
      case 'solved': {
        const now = must(
          await publicDb.from('scoreboard').select('points, place').eq('team_id', team.id).single(),
        )
        return { result: 'solved', team, total: now.points ?? 0, place: now.place ?? 1 }
      }
      case 'already':
      case 'taken_back':
      case 'closed':
        return { result: answer, team }
      case 'wrong':
        throw new ActionProblem('refused', 'This is not the flag.', {
          flag: 'This is not the flag. Look again.',
        })
      case 'too_many':
        throw new ActionProblem('too_many', 'Your team can try six times a minute. Wait a moment.')
      case 'too_many_hour':
        throw new ActionProblem(
          'too_many',
          'Thirty wrong tries on this challenge. Try another one and come back in an hour.',
        )
      default:
        throw new ActionProblem(
          'refused',
          'Your team does not play in the event of this challenge.',
        )
    }
  },
})
