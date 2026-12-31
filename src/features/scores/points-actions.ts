'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import { connectSchema, pointsSchema, undoSchema } from './schema'

function showNow() {
  clearCache(tags.dristi())
  refresh()
}

/**
 * One line of points. The database counts a request once, and asks before it adds a line that is
 * there already: `same_line` means that nothing was saved. `undone` is a request that was saved
 * before and taken back since, so it counts nothing.
 */
export const givePoints = staffAction({
  name: 'scores.points',
  right: 'scores',
  input: pointsSchema,
  limit: { max: 120, seconds: 60 },
  run: async ({ values: { requestId, team, points, reason, again }, db }) => {
    const answer = must(
      await db.rpc('score_add', {
        p_team: team,
        p_points: points,
        p_reason: reason,
        p_request_id: requestId,
        p_again: again,
      }),
    )
    if (answer === 'no_team') {
      throw new ActionProblem('refused', 'This team is not there any more.')
    }
    if (answer !== 'same_line') showNow()
    if (answer === 'repeated') {
      const { id } = must(
        await db.from('score_entries').select('id').eq('request_id', requestId).single(),
      )
      const undo = must(
        await db.from('score_entries').select('id').eq('reverses_id', id).maybeSingle(),
      )
      if (undo) return 'undone' as const
    }
    return answer as 'saved' | 'repeated' | 'same_line'
  },
})

/** Adds the opposite line, once. The old line stays, so everybody can see what happened. */
export const undoPoints = staffAction({
  name: 'scores.undo',
  right: 'scores',
  input: undoSchema,
  run: async ({ values: { requestId, entry }, db }) => {
    const isDone = must(await db.rpc('score_undo', { p_entry: entry, p_request_id: requestId }))
    if (!isDone) {
      const undo = must(
        await db.from('score_entries').select('id').eq('reverses_id', entry).maybeSingle(),
      )
      if (!undo) {
        throw new ActionProblem(
          'refused',
          'This line cannot be undone here. Change the result of a match in Matches.',
        )
      }
    }
    showNow()
  },
})

export const connectRepository = staffAction({
  name: 'scores.repository',
  right: 'scores',
  input: connectSchema,
  run: async ({ values: { team, repository }, db }) => {
    const row = must(
      await db.from('teams').select('id, event:events(kind)').eq('id', team).maybeSingle(),
    )
    if (row?.event.kind !== 'hackathon') {
      throw new ActionProblem('refused', 'This is not a team of a hackathon.')
    }
    try {
      must(await db.rpc('repository_connect', { p_team: team, p_full_name: repository }))
    } catch (error) {
      if (!(error instanceof DatabaseError) || error.code !== '23505') throw error
      throw new ActionProblem('invalid', undefined, {
        repository: 'Another team has this repository already.',
      })
    }
    showNow()
  },
})
