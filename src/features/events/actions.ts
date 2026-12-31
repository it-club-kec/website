'use server'

import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { refresh } from '@/lib/cache'
import { DatabaseError, must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import type { Json, TablesUpdate } from '@/lib/db/types'
import { clubMailbox } from '@/lib/email/mailbox'
import { makeSlug } from '@/lib/slug'
import { formatDay, formatTime, formatTimes, fromNepalInput } from '@/lib/time'
import {
  cancelSchema,
  closeSchema,
  copySchema,
  detailsSchema,
  eventIdSchema,
  registrationSchema,
  stepSchema,
} from './schema'
import { showNow } from './show-now'
import { eventForStaff, picturesOf } from './staff'

const gone = () =>
  new ActionProblem('refused', 'This event is in the trash. Bring it back first, then save.')
const linkTaken = () =>
  new ActionProblem('invalid', undefined, {
    slug: 'Another event has this link. It can also be in the trash.',
  })

async function savedEvent(db: SessionDb, id: number) {
  const columns = 'slug, state, starts_at, ends_at, place, opens_at, closes_at'
  const row = must(await db.from('events').select(columns).eq('id', id).maybeSingle())
  if (!row) throw gone()
  return row
}

/**
 * The sign-up times keep their distance to the start, as in a copy. What is over stays over. When the event
 * comes so much earlier that sign-up should be open already, it opens now, and it never closes at once.
 */
function signUpTimes(
  before: { starts_at: string; opens_at: string | null; closes_at: string | null },
  startsAt: string,
) {
  const later = Date.parse(startsAt) - Date.parse(before.starts_at)
  const move = (at: string | null, tooEarly: string | null) => {
    if (!at || later === 0 || Date.parse(at) <= Date.now()) return at
    const to = Date.parse(at) + later
    return to > Date.now() ? new Date(to).toISOString() : tooEarly
  }
  const { opens_at, closes_at } = before
  const moved = { opens_at: move(opens_at, null), closes_at: move(closes_at, closes_at) }
  return moved.opens_at === opens_at && moved.closes_at === closes_at ? null : moved
}

type Save = { id?: number; version?: number; event: { [column: string]: unknown }; steps?: Json }

/** The new version, or null when somebody else saved first. Nothing is saved then. */
async function save(db: SessionDb, { id, version, event, steps }: Save) {
  const answer = await db.rpc('event_save', {
    p_event: event as Json,
    p_schedule: steps,
    p_id: id,
    p_version: version,
  })
  try {
    const [saved] = must(answer)
    if (!saved) throw new Error('No answer')
    return { id: saved.saved_id, version: saved.saved_version }
  } catch (error) {
    if (!(error instanceof DatabaseError)) throw error
    if (error.message === 'stale_version') return null
    if (error.message === 'not_found') throw gone()
    if (error.code === '23505') throw linkTaken()
    if (error.message === 'has_answers') {
      throw new ActionProblem('invalid', undefined, {
        ends: 'People have already told us how it was, so the end stays as it is.',
      })
    }
    throw error
  }
}

async function theirs(id: number | undefined) {
  const event = id ? await eventForStaff(id) : null
  if (!event) throw gone()
  return event
}

export const saveDetails = staffAction({
  name: 'events.save',
  right: 'events',
  input: detailsSchema,
  run: async ({ values, db }) => {
    const { id, version: opened, event, steps, publish, wasPublished } = values
    const before = id ? await savedEvent(db, id) : null
    if (before && !publish && (before.state === 'published') !== wasPublished) {
      // The page shows the new state then, and the next press is a decision.
      refresh()
      throw new ActionProblem(
        'refused',
        wasPublished
          ? 'Somebody took this event off the site in the meantime. Nothing is saved yet. Press “Save” to keep your words in the draft.'
          : 'Somebody published this event in the meantime. Nothing is saved yet. Press “Save” to show your words on the website.',
      )
    }
    const signUp = before && signUpTimes(before, event.starts_at)
    const saved = await save(db, { id, version: opened, steps, event: { ...event, ...signUp } })
    const now = await theirs(saved?.id ?? id)
    if (saved) showNow(event.slug, before?.slug ?? event.slug)
    const { version, details } = now
    const plan = (startsAt: string, endsAt: string, place: string) =>
      [formatDay(startsAt), formatTimes(startsAt, endsAt), place].join()
    const hasMoved =
      before !== null &&
      plan(before.starts_at, before.ends_at, before.place) !==
        plan(now.startsAt, now.endsAt, now.place)
    const canTell =
      before?.state === 'published' && now.isPublished && Date.parse(now.startsAt) > Date.now()
    return {
      saved: saved !== null,
      id: now.id,
      version,
      details,
      /** How many people do not know the new time or place yet. */
      toTell: saved && canTell && hasMoved ? now.people : 0,
      signUpMoved: saved !== null && signUp !== null,
      pictures: await picturesOf(details, {
        coverId: String(event.cover_id ?? ''),
        blocks: JSON.stringify(event.blocks),
      }),
    }
  },
})

export const saveRegistration = staffAction({
  name: 'events.save_registration',
  right: 'events',
  input: registrationSchema,
  run: async ({ values, db }) => {
    const { id, event } = values
    const before = await theirs(id)
    const mistakes = {
      ...('opens_at' in event &&
        event.opens_at &&
        Date.parse(event.opens_at) >= Date.parse(before.startsAt) && {
          opens: 'The event starts before that.',
        }),
      ...('closes_at' in event &&
        event.closes_at &&
        Date.parse(event.closes_at) > Date.parse(before.startsAt) && {
          closes: 'The event starts before that. Sign-up closes at the start on its own.',
        }),
    }
    if (Object.keys(mistakes).length) throw new ActionProblem('invalid', undefined, mistakes)
    try {
      const saved = await save(db, values)
      if (saved) showNow(before.slug)
      const { version, registration } = await theirs(id)
      return { saved: saved !== null, version, registration }
    } catch (error) {
      if (!(error instanceof DatabaseError) || error.message !== 'seats_taken') throw error
      const taken = (await theirs(id)).registration.seatsTaken
      throw new ActionProblem('invalid', undefined, {
        seats: `${taken} people have a seat already. Use ${taken} or more.`,
      })
    }
  },
})

async function change(db: SessionDb, id: number, event: TablesUpdate<'events'>, inTrash = false) {
  const query = db.from('events').update(event).eq('id', id)
  const rows = must(
    await (inTrash ? query.not('deleted_at', 'is', null) : query.is('deleted_at', null)).select(
      'slug',
    ),
  )
  const slug = rows[0]?.slug
  if (!slug) throw new ActionProblem('refused', 'Somebody else changed this event. Load it again.')
  showNow(slug)
}

const steps = {
  publish: () => ({ state: 'published' }),
  'take-back': () => ({ state: 'draft' }),
  // Out of the trash it comes back as a draft, so nothing is public by surprise.
  delete: () => ({ state: 'draft', deleted_at: new Date().toISOString() }),
  'bring-back': () => ({ deleted_at: null }),
}

export const changeEvent = staffAction({
  name: 'events.change',
  right: 'events',
  input: stepSchema,
  run: ({ values: { id, to }, db }) => change(db, id, steps[to](), to === 'bring-back'),
})

export const tellChange = staffAction({
  name: 'events.tell_change',
  right: 'events',
  input: eventIdSchema,
  run: async ({ values: { id }, db }) => {
    const people = must(await db.rpc('event_tell_change', { p_event: id }))
    refresh()
    return { people }
  },
})

/** It stays on the website with the reason, and everybody gets one email. Nobody can take it back. */
export const cancelEvent = staffAction({
  name: 'events.cancel',
  right: 'events',
  input: cancelSchema,
  run: async ({ values: { id, reason }, db }) => {
    const { slug } = await theirs(id)
    try {
      const people = must(await db.rpc('event_cancel', { p_event: id, p_reason: reason }))
      showNow(slug)
      return { people }
    } catch (error) {
      if (!(error instanceof DatabaseError) || error.message !== 'started') throw error
      throw new ActionProblem('refused', 'This event has already started.')
    }
  },
})

/** For the emails of an event that wait for the next day. The worker sends them, a few each minute. */
export const sendRestFromMailbox = staffAction({
  name: 'events.gmail_rest',
  right: 'events',
  input: eventIdSchema,
  run: async ({ values: { id }, db }) => {
    if (!clubMailbox()) throw new ActionProblem('refused', 'No mailbox is set up.')
    const emails = must(await db.rpc('gmail_send_rest', { p_about: 'event', p_id: id }))
    refresh()
    return { emails }
  },
})

/** Works at once, whoever is editing: a full room cannot wait for a form. */
export const closeSignUp = staffAction({
  name: 'events.close_sign_up',
  right: 'events',
  input: closeSchema,
  run: ({ values: { id, closed }, db }) => change(db, id, { closed_by_hand: closed }),
})

/** The same event on another day, as a draft without any people. Every time moves with it. */
export const copyEvent = staffAction({
  name: 'events.copy',
  right: 'events',
  input: copySchema,
  limit: { max: 20, seconds: 60 },
  run: async ({ values: { id, title, date }, db }) => {
    const old = must(
      await db
        .from('events')
        .select('*, schedule:event_schedule(starts_at, title, details, is_break)')
        .eq('id', id)
        .maybeSingle(),
    )
    if (!old) throw gone()
    const later =
      Date.parse(fromNepalInput(date, formatTime(old.starts_at))) - Date.parse(old.starts_at)
    const move = <At extends string | null>(at: At) =>
      (at && new Date(Date.parse(at) + later).toISOString()) as At

    // A Google Form belongs to the old day: its answers would mix two events.
    const way = old.registration === 'google' ? 'none' : old.registration
    const copy = {
      event: {
        title,
        kind: old.kind,
        summary: old.summary,
        blocks: old.blocks,
        cover_key: old.cover_key,
        cover_id: old.cover_id,
        place: old.place,
        starts_at: move(old.starts_at),
        ends_at: move(old.ends_at),
        opens_at: move(old.opens_at),
        closes_at: move(old.closes_at),
        registration: way,
        seat_limit: old.seat_limit,
        waiting_list: old.waiting_list,
      },
      steps: old.schedule.map((step) => ({ ...step, starts_at: move(step.starts_at) })),
    }

    const wanted = makeSlug(title)
    const base = /\D/.test(wanted) ? wanted : makeSlug(old.slug)
    const nextFree = async () => {
      const used = must(await db.from('events').select('slug').like('slug', `${base}%`))
      const taken = new Set(used.map(({ slug }) => slug))
      let slug = base
      for (let count = 2; taken.has(slug); count++) slug = `${base}-${count}`
      return slug
    }
    // Somebody else can take the same link in between. Then the next one is free.
    for (let left = 10; ; left--) {
      const slug = await nextFree()
      try {
        const saved = await save(db, { ...copy, event: { ...copy.event, slug } })
        refresh()
        return { id: saved?.id ?? 0 }
      } catch (error) {
        if (!(error instanceof ActionProblem && error.fields?.slug) || left === 0) throw error
      }
    }
  },
})
