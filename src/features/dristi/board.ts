import type { Arena } from './arena'
import type { Ranked } from './ranked'

/** What `live_board` in 0500_dristi.sql sends. Times are ISO text. */
export type TeamRow = { id: number; name: string; people: number; points: number; place: number }

export type Challenge = {
  id: number
  slug: string
  title: string
  category: string
  points: number
  solvers: number
}

export type CtfBoard = {
  at: string
  event: number
  teams: (TeamRow & { solved: number[] })[]
  challenges: Challenge[]
  latest: { id: number; team: string; challenge: string; points: number; at: string }[]
  /** The first three teams, for the chart. */
  lines: { team: string; steps: { at: string; total: number }[] }[]
}

export type HackathonBoard = {
  at: string
  event: number
  scoring?: 'points' | 'commits'
  teams: TeamRow[]
  commits: number
  latest: {
    id: number
    team: string
    message: string
    files: number
    at: string
  }[]
  /** `hours` counts the commits of the last ten hours, the oldest hour first. */
  active: { id: number; name: string; commits: number; pushes: number; hours: number[] }[]
}

export type Match = {
  id: number
  game: string
  round: number
  slot: number
  team1: string | null
  team2: string | null
  score1: number | null
  score2: number | null
  state: 'next' | 'live' | 'done'
  at: string | null
}

export type GamesBoard = {
  at: string
  event: number
  teams: (TeamRow & { games: Record<string, number> })[]
  matches: Match[]
}

/** The first five teams with points of each event, for /dristi. */
export type Overview = { at: string } & Record<Arena, Ranked[]>

/** The board of a hackathon outside Dristi, by the address of its event. */
export type OwnBoard = `own-${string}`

export type Boards = Record<OwnBoard, HackathonBoard | null> & {
  hackathon: HackathonBoard | null
  ctf: CtfBoard | null
  games: GamesBoard | null
  overview: Overview
}
export type BoardName = keyof Boards
