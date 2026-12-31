'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import { ownEndSchema, ownSchema } from './schema'

async function showNow(slug: string) {
  clearCache(tags.dristi(), tags.events(), tags.event(slug))
  refresh()
}

/** Teams sign up for this hackathon, not single people. It is not part of Dristi. */
export const planOwn = staffAction({
  name: 'scores.plan_own',
  right: 'scores',
  input: ownSchema,
  run: async ({ values: { event, teamSize, scoring }, db }) => {
    const [found, people] = await Promise.all([
      db
        .from('events')
        .select(
          'slug, kind, part:festival_events!festival_events_event_id_fkey(festival_id, scoring), teams(count)',
        )
        .eq('id', event)
        .is('deleted_at', null)
        .maybeSingle()
        .then(must),
      db.from('event_seats').select('taken').eq('event_id', event).maybeSingle().then(must),
    ])
    if (found?.kind !== 'hackathon') {
      throw new ActionProblem('invalid', undefined, {
        event: 'Choose an event of the kind Hackathon.',
      })
    }
    const { slug, part, teams } = found
    if (part?.festival_id) {
      throw new ActionProblem('invalid', undefined, {
        event: 'This hackathon is part of Dristi already.',
      })
    }
    const values = { team_size: teamSize, scoring }
    if (part) {
      if (part.scoring !== scoring && (teams[0]?.count ?? 0) > 0) {
        throw new ActionProblem('invalid', undefined, {
          scoring: 'Teams signed up already, so the way to score stays.',
        })
      }
      must(await db.from('festival_events').update(values).eq('event_id', event).select('event_id'))
    } else {
      if ((people?.taken ?? 0) > 0) {
        throw new ActionProblem('invalid', undefined, {
          event: 'People signed up for it one by one already. Make a new event for teams.',
        })
      }
      try {
        const row = { ...values, event_id: event, festival_id: null, arena: 'hackathon' }
        must(await db.from('festival_events').insert(row))
      } catch (error) {
        if (error instanceof DatabaseError && error.code === '23505')
          throw new ActionProblem('changed')
        throw error
      }
    }
    await showNow(slug)
  },
})

/** Only while nobody signed up. The event itself stays. */
export const endOwn = staffAction({
  name: 'scores.end_own',
  right: 'scores',
  input: ownEndSchema,
  run: async ({ values: { event }, db }) => {
    const found = must(
      await db.from('events').select('slug, teams(count)').eq('id', event).maybeSingle(),
    )
    if (!found) throw new ActionProblem('refused', 'This event is not there any more.')
    if ((found.teams[0]?.count ?? 0) > 0) {
      throw new ActionProblem('refused', 'Teams signed up already, so this stays a team event.')
    }
    must(await db.from('festival_events').delete().eq('event_id', event).is('festival_id', null))
    await showNow(found.slug)
  },
})
