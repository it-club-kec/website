import type { Arena } from '@/features/dristi/arena'
import { amount } from '@/lib/time'

type Times = { startsAt: string; endsAt: string }

export type PlannedEvent = Times & {
  id: number
  title: string
  isPublished: boolean
  way: 'form' | 'google' | 'none'
  closedByHand: boolean
  closesAt: string | null
  teams: number
  challenges: {
    title: string
    isPublished: boolean
    opensAt: string
    closesAt: string
    hasFlag: boolean
  }[]
  /** Teams without a repository, and teams whose repository was never heard of. */
  repositories: { missing: number; silent: number }
  matches: { total: number; withoutTime: number }
}

export type FestivalPlan = Times & {
  id: number
  title: string
  isPublished: boolean
  arenas: Record<Arena, { event: PlannedEvent; teamSize: number } | null>
}

/** What still has to happen before the day. `where` is the page that fixes it. */
export type Missing = { text: string; where: 'event' | 'sign-up' | 'arena' | 'work' | null }

const names = (titles: string[]) =>
  titles.length > 3
    ? `${titles.slice(0, 3).join(', ')} and ${titles.length - 3} more`
    : titles.join(', ')

const about = (titles: string[], one: string, many: string) =>
  `${amount(titles.length, 'challenge')} ${titles.length === 1 ? one : many}: ${names(titles)}`

export function missingInFestival(
  { isPublished }: FestivalPlan,
  { registrationOn }: { registrationOn: boolean },
): Missing[] {
  return [
    ...(isPublished
      ? []
      : [
          {
            text: 'The festival is a draft, so /dristi does not show it.',
            where: 'event' as const,
          },
        ]),
    ...(registrationOn
      ? []
      : [
          {
            text: 'Sign-up is switched off for the whole website. An admin can switch it on.',
            where: null,
          },
        ]),
  ]
}

export function missingInArena(
  arena: Arena,
  event: PlannedEvent,
  { now, hearsGitHub, opensAt }: { now: number; hearsGitHub: boolean; opensAt: string },
): Missing[] {
  if (now >= Date.parse(event.endsAt)) return []
  const list: Missing[] = []
  const add = (isWrong: boolean, text: string, where: Missing['where']) => {
    if (isWrong) list.push({ text, where })
  }
  const { teams, challenges, matches, repositories } = event
  const hasStarted = now >= Date.parse(event.startsAt)

  add(!event.isPublished, 'The event is a draft, so nobody can see it.', 'event')
  add(
    Date.parse(event.startsAt) < Date.parse(opensAt),
    'It starts before the festival does, so the website keeps it closed until then. Correct one of the dates.',
    'event',
  )
  if (!hasStarted) {
    const isOver = event.closesAt !== null && Date.parse(event.closesAt) <= now
    add(
      event.way !== 'form',
      'Teams cannot register. Choose "A form on our website" for sign-up.',
      'sign-up',
    )
    add(event.way === 'form' && teams === 0 && !isOver, 'No team has registered yet.', 'arena')
    add(
      event.way === 'form' && teams === 0 && (isOver || event.closedByHand),
      'Sign-up is closed and there is no team.',
      'sign-up',
    )
  }

  if (arena === 'ctf') {
    const titles = (wrong: (one: (typeof challenges)[number]) => boolean) =>
      challenges.filter(wrong).map(({ title }) => title)
    const drafts = titles((one) => !one.isPublished)
    const open = titles((one) => !one.hasFlag)
    const early = titles((one) => Date.parse(one.opensAt) < Date.parse(event.startsAt))
    const late = titles((one) => Date.parse(one.closesAt) > Date.parse(event.endsAt))
    add(challenges.length === 0, 'There is no challenge yet.', 'work')
    add(open.length > 0, about(open, 'has no flag', 'have no flag'), 'work')
    add(drafts.length > 0, about(drafts, 'is a draft', 'are drafts'), 'work')
    add(
      early.length > 0,
      about(early, 'opens before the CTF starts', 'open before the CTF starts'),
      'work',
    )
    add(late.length > 0, about(late, 'closes after the CTF', 'close after the CTF'), 'work')
  }

  if (arena === 'hackathon') {
    add(
      !hearsGitHub,
      'The website cannot receive messages from GitHub yet. Ask the person who looks after the website.',
      null,
    )
    add(
      repositories.missing > 0,
      `${amount(repositories.missing, 'team')} without a repository.`,
      'work',
    )
    add(
      repositories.silent > 0,
      `${amount(repositories.silent, 'repository', 'repositories')} without a message from GitHub.`,
      'work',
    )
  }

  if (arena === 'games') {
    add(matches.total === 0, 'No match is planned yet.', 'work')
    add(
      matches.withoutTime > 0,
      `${amount(matches.withoutTime, 'match', 'matches')} without a time.`,
      'work',
    )
  }
  return list
}

const grace = 7 * 24 * 60 * 60 * 1000

/** Judges still change points in the days after a festival, so it stays in front for a week. */
export function festivalInFront<F extends Times & { hasArenas: boolean }>(
  festivals: F[],
  now: number,
): F | undefined {
  const planned = festivals.filter(({ hasArenas }) => hasArenas)
  const all = planned.length > 0 ? planned : festivals
  const byStart = [...all].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  return byStart.find(({ endsAt }) => Date.parse(endsAt) + grace > now) ?? byStart.at(-1)
}
