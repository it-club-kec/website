import type { Match } from './board'

/** `match` is null for a later match that nobody planned yet. */
export type Cell = { slot: number; number: number; match: Match | null }
export type Round = { title: string; cells: (Cell | null)[] }
export type Bracket = { game: string; rounds: Round[] }

const titles: Record<number, string> = { 1: 'Final', 2: 'Semi-finals', 4: 'Quarter-finals' }
/** More first matches than this are shown as they are, without the empty places between them. */
const largest = 64

/**
 * Winners of the places 1 and 2 meet in place 1 of the next round, see `match_save` in 0500_dristi.sql.
 * An empty place in the first round is a team that goes on without a match.
 */
export function brackets(matches: Match[]): Bracket[] {
  const games = [...new Set(matches.map(({ game }) => game))]
  return games.map((game) => {
    const own = matches.filter((match) => match.game === game)
    let size = 1
    for (const { round, slot } of own) while (size < slot * 2 ** (round - 1)) size *= 2
    let number = 0
    const cell = (slot: number, match: Match | null): Cell => ({ slot, number: ++number, match })

    if (size > largest) {
      const numbers = [...new Set(own.map(({ round }) => round))].sort((a, b) => a - b)
      const rounds = numbers.map((round) => ({
        title: `Round ${round}`,
        cells: own
          .filter((match) => match.round === round)
          .sort((a, b) => a.slot - b.slot)
          .map((match) => cell(match.slot, match)),
      }))
      return { game, rounds }
    }

    const rounds: Round[] = []
    let before: (Cell | null)[] = []
    for (let round = 1, places = size; places >= 1; round++, places /= 2) {
      const cells = Array.from({ length: places }, (_, index) => {
        const match = own.find((one) => one.round === round && one.slot === index + 1) ?? null
        return match || before[index * 2] || before[index * 2 + 1] ? cell(index + 1, match) : null
      })
      before = cells
      if (cells.some(Boolean)) rounds.push({ title: titles[places] ?? `Round ${round}`, cells })
    }
    return { game, rounds }
  })
}

export const winnerOf = ({ state, score1, score2 }: Match) =>
  state === 'done' && score1 !== null && score2 !== null && score1 !== score2
    ? score1 > score2
      ? 1
      : 2
    : null
