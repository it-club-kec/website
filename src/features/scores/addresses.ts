import type { Route } from 'next'

const home = '/dashboard/dristi'

export const festivalPage = (festival?: number) =>
  `${home}${festival ? `?festival=${festival}` : ''}` as Route

/** `event` is the hackathon, the CTF or the games day. Its first page holds the teams and points. */
export const arenaPage = (event: number, ...more: (string | number)[]) =>
  [home, event, ...more].join('/') as Route

/** The page of an arena that is not about teams. */
export const works = {
  hackathon: { path: 'repositories', label: 'Repositories' },
  ctf: { path: 'challenges', label: 'Challenges' },
  games: { path: 'matches', label: 'Matches' },
} as const

export const challengeTile = (id: number) => `challenge-${id}`
