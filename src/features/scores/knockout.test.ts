import { expect, test } from 'vitest'
import { brackets } from '@/features/dristi/bracket'
import { comesFromMatch, planKnockout } from './knockout'

const teams = (count: number) => Array.from({ length: count }, (_, index) => index + 1)

test('four teams: two matches, then the final', () => {
  expect(planKnockout(teams(4))).toEqual([
    { round: 1, slot: 1, team1: 1, team2: 2 },
    { round: 1, slot: 2, team1: 3, team2: 4 },
    { round: 2, slot: 1, team1: null, team2: null },
  ])
})

test('three teams: one waits in the final', () => {
  expect(planKnockout(teams(3))).toEqual([
    { round: 1, slot: 2, team1: 2, team2: 3 },
    { round: 2, slot: 1, team1: 1, team2: null },
  ])
})

test('any number of teams: everybody enters once, and one match less than teams decides it', () => {
  expect(planKnockout([])).toEqual([])
  expect(planKnockout([1])).toEqual([])
  for (let count = 2; count <= 128; count++) {
    const plan = planKnockout(teams(count))
    expect(plan).toHaveLength(count - 1)
    const entered = plan.flatMap(({ team1, team2 }) => [team1, team2].filter((id) => id !== null))
    expect(entered.toSorted((a, b) => a! - b!)).toEqual(teams(count))

    // How the database finds the final: the match that stands over all places of round 1.
    const places = ({ round, slot }: { round: number; slot: number }) => slot * 2 ** (round - 1)
    const size = Math.max(...plan.map(places))
    expect(plan.filter(({ round }) => 2 ** (round - 1) >= size)).toHaveLength(1)
    for (const match of plan) {
      for (const side of [1, 2] as const) {
        const team = side === 1 ? match.team1 : match.team2
        expect(team === null).toBe(comesFromMatch(match, side, plan))
      }
    }
  }
})

test('the public page draws the plan as a whole tree', () => {
  const matches = planKnockout(teams(6)).map((match, id) => ({
    ...match,
    ...{ id, game: 'Chess', score1: null, score2: null, state: 'next' as const, at: null },
    team1: match.team1 && `Team ${match.team1}`,
    team2: match.team2 && `Team ${match.team2}`,
  }))
  const [chess] = brackets(
    matches.map((one) => ({ ...one, team1: one.team1 || null, team2: one.team2 || null })),
  )
  expect(chess?.rounds.map(({ title, cells }) => [title, cells.filter(Boolean).length])).toEqual([
    ['Quarter-finals', 2],
    ['Semi-finals', 2],
    ['Final', 1],
  ])
})
