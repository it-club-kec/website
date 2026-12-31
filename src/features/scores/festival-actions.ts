'use server'

import { refresh } from 'next/cache'
import { arenaNames } from '@/features/dristi/arena'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import { planSchema } from './schema'

/** Says which event is the hackathon, the CTF or the games day of a festival. */
export const planArena = staffAction({
  name: 'scores.plan',
  right: 'scores',
  input: planSchema,
  run: async ({ values: { festival, arena, event, teamSize, was }, db }) => {
    const table = () => db.from('festival_events')
    /** Only the row that the page showed changes, so somebody else's new plan stays. */
    async function save() {
      try {
        if (!was) {
          if (row) must(await table().insert(row))
          return Boolean(row)
        }
        const shown = { ...part, event_id: was.event, team_size: was.teamSize }
        const query = row ? table().update(row) : table().delete()
        return must(await query.match(shown).select('event_id')).length > 0
      } catch (error) {
        if (error instanceof DatabaseError && error.code === '23505') return false
        throw error
      }
    }
    const both = must(
      await db
        .from('events')
        .select('id, kind')
        .in('id', [festival, ...(event ? [event] : [])])
        .is('deleted_at', null),
    )
    const kindOf = (id: number) => both.find((row) => row.id === id)?.kind
    if (kindOf(festival) !== 'festival') {
      throw new ActionProblem(
        'refused',
        'This festival is not there any more. Load the page again.',
      )
    }
    if (event && kindOf(event) !== arena) {
      throw new ActionProblem('invalid', undefined, {
        event: `Choose an event of the kind ${arenaNames[arena]}.`,
      })
    }
    const row = event && { event_id: event, festival_id: festival, arena, team_size: teamSize }
    const part = { festival_id: festival, arena }
    if (!(await save())) {
      const [now, elsewhere] = await Promise.all([
        table().select('event_id, team_size').match(part).maybeSingle(),
        table()
          .select('festival_id')
          .eq('event_id', event ?? 0)
          .maybeSingle(),
      ])
      const saved = must(now)
      const isMine = row
        ? saved?.event_id === event && saved.team_size === teamSize
        : saved === null
      const other = must(elsewhere)
      if (other && other.festival_id !== festival) {
        throw new ActionProblem('invalid', undefined, {
          event: 'This event has its place already, in another festival or outside Dristi.',
        })
      }
      if (!isMine) throw new ActionProblem('changed')
    }
    clearCache(tags.dristi(), tags.opening())
    refresh()
  },
})
