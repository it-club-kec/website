import 'server-only'
import { adminDb } from './admin'
import { must } from './must'

type Listed = {
  name: string
  email: string
  state: string
  signed_up_at: string
  came_at: string | null
}

/**
 * Everybody who signed up for an event, for a file. Check the role with `staffAction` and the password first.
 * The database checks the role of `actor` once more, and writes in Activity that they took the list.
 */
export async function peopleList(actor: string, event: number) {
  return must(await adminDb.rpc('people_download', { p_actor: actor, p_event: event })) as Listed[]
}
