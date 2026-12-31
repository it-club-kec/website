'use server'

import { refresh } from 'next/cache'
import { asBytes, flagHash } from '@/features/dristi/secrets'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, tags } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import type { Json } from '@/lib/db/types'
import {
  addHintSchema,
  changeChallengeSchema,
  changeHintSchema,
  removeHintSchema,
  saveChallengeSchema,
  setFlagSchema,
} from './challenge-schema'
import { challengeForStaff } from './challenges'

const gone = () =>
  new ActionProblem('refused', 'This challenge is in the trash. Bring it back first.')

function showNow() {
  clearCache(tags.dristi())
  refresh()
}

async function mustExist(db: SessionDb, challenge: number) {
  const row = must(
    await db
      .from('challenges')
      .select('id')
      .eq('id', challenge)
      .is('deleted_at', null)
      .maybeSingle(),
  )
  if (!row) throw gone()
}

export const saveChallenge = staffAction({
  name: 'scores.save_challenge',
  right: 'scores',
  input: saveChallengeSchema,
  run: async ({ values: { event, id, version, challenge }, db }) => {
    const table = db.from('challenges')
    const row = { ...challenge, blocks: challenge.blocks as Json[] }
    async function save() {
      try {
        if (id) {
          const query = table.update(row).eq('id', id).eq('event_id', event)
          return must(
            await query
              .eq('version', version ?? 0)
              .is('deleted_at', null)
              .select('id'),
          )
        }
        const part = must(
          await db
            .from('festival_events')
            .select('arena')
            .match({ event_id: event, arena: 'ctf' })
            .maybeSingle(),
        )
        if (!part) throw new ActionProblem('refused', 'This event is not the CTF of a festival.')
        return must(await table.insert({ ...row, event_id: event }).select('id'))
      } catch (error) {
        if (!(error instanceof DatabaseError) || error.code !== '23505') throw error
        throw new ActionProblem('invalid', undefined, {
          slug: 'Another challenge has this link. It can also be in the trash.',
        })
      }
    }
    const [saved] = await save()
    const now = await challengeForStaff(event, saved?.id ?? id ?? 0)
    if (!now) throw gone()
    if (saved) showNow()
    const { values: current, pictures } = now
    return { saved: Boolean(saved), id: now.id, version: now.version, current, pictures }
  },
})

const steps = {
  publish: () => ({ state: 'published' }),
  'take-back': () => ({ state: 'draft' }),
  // Out of the trash it comes back as a draft, so players see nothing by surprise.
  delete: () => ({ state: 'draft', deleted_at: new Date().toISOString() }),
  'bring-back': () => ({ deleted_at: null }),
}

export const changeChallenge = staffAction({
  name: 'scores.change_challenge',
  right: 'scores',
  input: changeChallengeSchema,
  run: async ({ values: { id, to }, db }) => {
    const query = db.from('challenges').update(steps[to]()).eq('id', id)
    const rows = must(
      await (
        to === 'bring-back' ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)
      ).select('id'),
    )
    if (rows.length === 0) {
      throw new ActionProblem('refused', 'Somebody else changed this challenge. Load it again.')
    }
    showNow()
  },
})

/** Only a keyed hash leaves this function, and nothing gives it back. */
export const setFlag = staffAction({
  name: 'scores.set_flag',
  right: 'scores',
  input: setFlagSchema,
  run: async ({ values: { challenge, flag }, db }) => {
    await mustExist(db, challenge)
    const hash = asBytes(flagHash(challenge, flag))
    must(await db.rpc('challenge_flag_set', { p_challenge: challenge, p_flag_hash: hash }))
    showNow()
  },
})

const now = () => new Date().toISOString()

export const addHint = staffAction({
  name: 'scores.add_hint',
  right: 'scores',
  input: addHintSchema,
  run: async ({ values: { challenge, body, shown }, db }) => {
    await mustExist(db, challenge)
    const table = db.from('challenge_hints')
    // The same words again are the same form, sent again after a lost answer.
    const same = must(await table.select('shown_at').eq('challenge_id', challenge).eq('body', body))
    const isSaved = same.some(({ shown_at }) =>
      shown ? Date.parse(shown_at) === Date.parse(shown) : Date.parse(shown_at) <= Date.now(),
    )
    if (same.length > 0 && !isSaved) {
      throw new ActionProblem('invalid', undefined, {
        body: 'This hint is there already, for another time. Change that one.',
      })
    }
    if (!isSaved) {
      must(await table.insert({ challenge_id: challenge, body, shown_at: shown ?? now() }))
    }
    showNow()
  },
})

export const changeHint = staffAction({
  name: 'scores.change_hint',
  right: 'scores',
  input: changeHintSchema,
  run: async ({ values: { id, body, shown = now(), was }, db }) => {
    const rows = must(
      await db
        .from('challenge_hints')
        .update({ body, shown_at: shown })
        .match({ id, body: was.body, shown_at: was.shownAt })
        .select('id'),
    )
    if (rows.length === 0) throw new ActionProblem('changed')
    showNow()
  },
})

export const removeHint = staffAction({
  name: 'scores.remove_hint',
  right: 'scores',
  input: removeHintSchema,
  run: async ({ values: { id, was }, db }) => {
    const table = db.from('challenge_hints')
    const shown = { id, body: was.body, shown_at: was.shownAt }
    const rows = must(await table.delete().match(shown).select('id'))
    const left = rows.length ? null : must(await table.select('id').eq('id', id).maybeSingle())
    if (left) throw new ActionProblem('changed')
    showNow()
  },
})
