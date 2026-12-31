export type PlannedMatch = {
  round: number
  slot: number
  team1: number | null
  team2: number | null
}

export const mostTeams = 128

/**
 * Every match of a knockout, the final too. Winners of the places 1 and 2 meet in place 1 of the
 * next round, see `match_next` in the database. When the number of teams is not 2, 4, 8 and so on,
 * the first teams start in round 2.
 */
export function planKnockout(teams: number[]): PlannedMatch[] {
  if (teams.length < 2) return []
  let size = 2
  while (size < teams.length) size *= 2
  const goOn = size - teams.length
  const [early, playing] = [teams.slice(0, goOn), teams.slice(goOn)]

  const matches: PlannedMatch[] = []
  for (let slot = goOn + 1; slot <= size / 2; slot++) {
    const at = (slot - goOn - 1) * 2
    matches.push({ round: 1, slot, team1: playing[at]!, team2: playing[at + 1]! })
  }
  for (let round = 2, places = size / 4; places >= 1; round++, places /= 2) {
    for (let slot = 1; slot <= places; slot++) {
      const waiting = (place: number) => (round === 2 ? (early[place - 1] ?? null) : null)
      matches.push({ round, slot, team1: waiting(slot * 2 - 1), team2: waiting(slot * 2) })
    }
  }
  return matches
}

/** Whether a team gets to this side of a match by winning, so nobody writes it by hand. */
export const comesFromMatch = (
  { round, slot }: { round: number; slot: number },
  side: 1 | 2,
  all: { round: number; slot: number }[],
) => all.some((one) => one.round === round - 1 && one.slot === slot * 2 - (side === 1 ? 1 : 0))
