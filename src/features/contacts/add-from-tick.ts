import 'server-only'
import type { AdminDb } from '@/lib/action'
import { DatabaseError, must } from '@/lib/db/must'
import { contactId } from '@/lib/links'
import { logProblem } from '@/lib/log'
import type { News } from './schema'

/**
 * Puts somebody on the contact list if they ticked the box. Call it after the sign-up itself is saved.
 * It never stops the sign-up and never says whether the person was on the list already.
 */
export async function addFromTick(
  db: AdminDb,
  person: News & { name: string; email: string },
  /** `note` is the event or the form, in words that staff understand. */
  { source, note }: { source: 'event' | 'form'; note: string },
) {
  if (!person.news) return
  try {
    must(
      await db.rpc('contact_tick', {
        p_contact: {
          person: contactId(person.email),
          name: person.name,
          email: person.email,
          phone: person.newsPhone ?? '',
          college: person.newsCollege ?? '',
          class: person.newsClass ?? '',
          interests: person.newsInterests ?? [],
        },
        p_source: source,
        p_note: note,
      }),
    )
  } catch (error) {
    logProblem('contacts.tick', {
      kind: error instanceof Error ? error.name : 'unknown',
      code: error instanceof DatabaseError ? error.code : undefined,
    })
  }
}
