import type { CtfBoard, HackathonBoard, TeamRow } from './board'
import { count } from './words'

/** One row of any board. `stat` is a short extra, such as "7 solved". It is hidden on a phone. */
export type Ranked = Pick<TeamRow, 'id' | 'name' | 'points' | 'place'> & {
  detail: string
  stat?: string
  /** What `points` counts, when it is not points. */
  unit?: 'commit'
}

export const rankedRow = ({ id, name, points, place, people }: TeamRow): Ranked => ({
  id,
  name,
  points,
  place,
  detail: count(people, 'member'),
})

export const rankHackathon = (board: HackathonBoard | null): Ranked[] =>
  (board?.teams ?? []).map((team) => ({
    ...rankedRow(team),
    ...(board?.scoring === 'commits' && { unit: 'commit' }),
  }))

export const rankCtf = (board: CtfBoard | null): Ranked[] =>
  (board?.teams ?? []).map((team) => ({ ...rankedRow(team), stat: `${team.solved.length} solved` }))
