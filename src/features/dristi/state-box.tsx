import 'server-only'
import type { Registration } from '@/features/events/event'
import { siteSettings } from '@/features/site/queries'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { sessionDb } from '@/lib/db/session'
import { rightNow } from '@/lib/made-at'
import { isArena } from './arena'
import { editionOf, standard, toCountdown } from './edition'
import { withSwitch } from './registration'
import { StateForm } from './state-form'

/** Drafts too, because an edition is prepared before anybody sees it. */
async function festivalToEdit(id: number) {
  const db = await sessionDb()
  const row = must(
    await db
      .from('events')
      .select(
        `id, title, state, starts_at, ends_at,
        settings:festival_settings(edition, countdown_on, countdown_to, countdown_words, after_words, details_shown, opened_at, version),
        parts:festival_events!festival_events_festival_id_fkey(arena,
          event:events!festival_events_event_id_fkey(starts_at, ends_at, state, deleted_at, registration,
            opens_at, closes_at, closed_by_hand, seat_limit, teams(blocked)))`,
      )
      .eq('id', id)
      .eq('kind', 'festival')
      .is('deleted_at', null)
      .maybeSingle(),
  )
  if (!row) return null
  const { registrationOn } = await siteSettings()
  return {
    ...{ id: row.id, title: row.title, startsAt: row.starts_at, endsAt: row.ends_at },
    ...{ version: row.settings?.version ?? null, edition: editionOf(row) },
    countdown: row.settings ? toCountdown(row.settings) : standard,
    ...{
      detailsShown: row.settings?.details_shown ?? true,
      openedAt: row.settings?.opened_at ?? null,
    },
    isPublished: row.state === 'published',
    arenas: row.parts.flatMap(({ arena, event }) => {
      // The page shows only published events, so the preview counts to those as well.
      if (!isArena(arena) || event.deleted_at || event.state !== 'published') return []
      const registration: Registration = {
        ...{ way: event.registration as Registration['way'], googleFormUrl: null },
        ...{ opensAt: event.opens_at, closesAt: event.closes_at },
        ...{ closedByHand: event.closed_by_hand, seatLimit: event.seat_limit },
        seatsTaken: event.teams.filter(({ blocked }) => !blocked).length,
        waitingList: false,
      }
      const part = { arena, startsAt: event.starts_at, endsAt: event.ends_at, registration }
      return [withSwitch(part, registrationOn)]
    }),
  }
}
export type FestivalToEdit = NonNullable<Awaited<ReturnType<typeof festivalToEdit>>>

async function nextToEdit() {
  const db = await sessionDb()
  return must(await db.from('dristi_next').select('shown, edition, line, version').single())
}
export type NextToEdit = Awaited<ReturnType<typeof nextToEdit>>

/** The one place that decides what visitors see on /dristi. Without a festival only "not sure yet" is possible. */
export async function StateBox({ festival: id }: { festival?: number }) {
  const [festival, next, shown, now] = await Promise.all([
    id ? festivalToEdit(id) : null,
    nextToEdit(),
    publicDb.rpc('current_festival'),
    rightNow(),
  ])
  const onSite = must(shown)
  // Another festival is another form. A save must not start it again, because somebody may be typing.
  return (
    <StateForm
      key={festival?.id ?? 0}
      festival={festival}
      next={next}
      isOther={onSite !== null && onSite !== festival?.id}
      madeAt={now}
    />
  )
}
