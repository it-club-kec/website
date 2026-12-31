'use server'

import { randomInt } from 'node:crypto'
import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import { planKnockout } from './knockout'
import { matchById } from './matches'
import { changeMatchSchema, planGameSchema, removeGameSchema, resultSchema } from './match-schema'

const gone = () => new ActionProblem('refused', 'This match is not there any more.')

function showNow() {
  clearCache(tags.dristi())
  refresh()
}

function shuffled<T>(list: T[]) {
  const left = [...list]
  return list.map(() => left.splice(randomInt(left.length), 1)[0]!)
}

/** Draws the teams and plans every match up to the final, in one step. */
export const planGame = staffAction({
  name: 'scores.plan_game',
  right: 'scores',
  input: planGameSchema,
  run: async ({ values: { event, game, teams, starts, minutes }, db }) => {
    const at = (index: number) =>
      starts ? new Date(Date.parse(starts) + index * minutes * 60_000).toISOString() : null
    const matches = planKnockout(shuffled(teams)).map((match, index) => ({
      ...match,
      at: at(index),
    }))
    const answer = must(
      await db.rpc('game_plan', { p_event: event, p_game: game, p_matches: matches }),
    )
    if (answer === 'planned') {
      throw new ActionProblem('invalid', undefined, {
        game: 'This game has its matches already. Load the page again to see them.',
      })
    }
    if (answer === 'bad_teams') {
      throw new ActionProblem('refused', 'The list of teams changed. Load the page again.')
    }
    if (answer !== 'saved') {
      throw new ActionProblem('refused', 'This event is not there any more.')
    }
    showNow()
  },
})

export const removeGame = staffAction({
  name: 'scores.remove_game',
  right: 'scores',
  input: removeGameSchema,
  run: async ({ values: { event, game }, db }) => {
    const answer = must(await db.rpc('game_unplan', { p_event: event, p_game: game }))
    if (answer === 'played') {
      throw new ActionProblem('refused', 'This game has results already, so its matches stay.')
    }
    showNow()
  },
})

/** Time and teams of a match that is not played. */
export const changeMatch = staffAction({
  name: 'scores.change_match',
  right: 'scores',
  input: changeMatchSchema,
  run: async ({ values: { id, version, team1, team2, starts = null }, db }) => {
    const answer = must(
      await db.rpc('match_change', {
        ...{ p_match: id, p_version: version, p_teams: { team1, team2 } },
        ...(starts && { p_starts: starts }),
      }),
    )
    if (answer === 'not_found') throw gone()
    if (answer === 'comes_from_match') {
      throw new ActionProblem('refused', 'The winner of an earlier match comes to this place.')
    }
    if (answer === 'busy_team1' || answer === 'busy_team2') {
      throw new ActionProblem('invalid', undefined, {
        [answer.slice(5)]: 'This team has another match in this game.',
      })
    }
    if (answer === 'bad_team') {
      throw new ActionProblem('refused', 'The list of teams changed. Load the page again.')
    }
    if (answer !== 'saved') throw new ActionProblem('changed')
    showNow()
  },
})

/**
 * `later`: nothing is saved, because a later match would lose its result. Ask, then send `clearLater`.
 * `theirs`: nothing is saved, because somebody else saved this match first. `match` is what they saved.
 */
export const saveResult = staffAction({
  name: 'scores.result',
  right: 'scores',
  input: resultSchema,
  limit: { max: 120, seconds: 60 },
  run: async ({ values: { id, version, state, score1, score2, teams, clearLater }, db }) => {
    try {
      const answer = must(
        await db.rpc('match_save', {
          p_match: id,
          p_version: version,
          p_state: state,
          p_score1: score1,
          p_score2: score2,
          p_clear_later: clearLater,
        }),
      )
      if (answer === 'later_played') return { state: 'later' as const }
      if (answer === 'not_found') throw gone()
      if (answer !== 'saved') {
        throw new ActionProblem('refused', 'Both teams of this match must be known first.')
      }
    } catch (error) {
      if (!(error instanceof DatabaseError) || error.message !== 'stale_version') throw error
      const match = await matchById(id)
      if (!match) throw gone()
      const isMine =
        match.state === state &&
        match.sides.every((side, index) => (side?.id ?? null) === teams[index]) &&
        (state === 'next' || (match.score1 === score1 && match.score2 === score2))
      showNow()
      // The same result under a newer version: this form arrived twice, or two people agree.
      return isMine ? { state: 'saved' as const } : { state: 'theirs' as const, match }
    }
    showNow()
    return { state: 'saved' as const }
  },
})
