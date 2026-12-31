import type { GamesBoard, Match } from './board'
import { winnerOf } from './bracket'
import { rankedRow, type Ranked } from './ranked'
import { count } from './words'

const winsOf = (matches: Match[], team: string) =>
  matches.filter((match) => {
    const winner = winnerOf(match)
    return winner && match[`team${winner}`] === team
  }).length

/** All games together, or one. Then the points of that game alone decide, and equal points share a place. */
export function rankGames(board: GamesBoard | null, game?: string): Ranked[] {
  if (!board) return []
  const teams = board.teams.filter(({ games }) => !game || game in games)
  const matches = board.matches.filter((match) => !game || match.game === game)
  const rows = teams.map((team) => ({
    ...rankedRow(team),
    points: game ? (team.games[game] ?? 0) : team.points,
    detail: Object.keys(team.games).join(', ') || count(team.people, 'member'),
    stat: count(winsOf(matches, team.name), 'win'),
  }))
  if (!game) return rows
  return rows
    .map((team) => ({
      ...team,
      place: rows.filter(({ points }) => points > team.points).length + 1,
    }))
    .sort((a, b) => a.place - b.place)
}
