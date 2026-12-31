'use server'

import { refresh } from 'next/cache'
import { asBytes, codeHash, newTeamCode } from '@/features/dristi/secrets'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import { addTeamSchema, blockSchema, newCodeSchema } from './schema'

const gone = () => new ActionProblem('refused', 'This team is not there any more.')

function showNow() {
  clearCache(tags.dristi())
  refresh()
}

/** The answer holds the code, once. The same form sent again gives the same code, not a second team. */
export const addTeam = staffAction({
  name: 'scores.add_team',
  right: 'scores',
  input: addTeamSchema,
  run: async ({ values: { requestId, event, team, name, email, others }, db }) => {
    const code = newTeamCode('staff', requestId, String(event), team, name, email, ...others)
    const answer = must(
      await db.rpc('team_add', {
        p_event: event,
        p_name: team,
        p_members: [{ name, email }, ...others.map((other) => ({ name: other }))],
        p_code_hash: asBytes(codeHash(code)),
      }),
    )
    if (answer === 'name_taken') {
      throw new ActionProblem('invalid', undefined, {
        team: 'Another team has this name. It can also be a blocked one.',
      })
    }
    if (answer === 'bad_members') {
      throw new ActionProblem('invalid', undefined, {
        others: 'These are more people than one team can have in this event.',
      })
    }
    if (answer !== 'saved') {
      throw new ActionProblem('refused', 'This event is not there any more.')
    }
    showNow()
    return { name: team, code }
  },
})

export const giveNewCode = staffAction({
  name: 'scores.new_code',
  right: 'scores',
  input: newCodeSchema,
  run: async ({ values: { requestId, team }, db }) => {
    const row = must(await db.from('teams').select('name').eq('id', team).maybeSingle())
    if (!row) throw gone()
    const code = newTeamCode('staff', requestId, String(team))
    const hash = asBytes(codeHash(code))
    try {
      must(await db.rpc('team_code_set', { p_team: team, p_code_hash: hash }))
    } catch (error) {
      if (error instanceof DatabaseError && error.code === '23503') throw gone()
      throw error
    }
    showNow()
    return { name: row.name, code }
  },
})

export const blockTeam = staffAction({
  name: 'scores.block_team',
  right: 'scores',
  input: blockSchema,
  run: async ({ values: { team, blocked }, db }) => {
    const rows = must(await db.from('teams').update({ blocked }).eq('id', team).select('id'))
    if (rows.length === 0) throw gone()
    showNow()
  },
})
