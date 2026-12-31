import 'server-only'
import { must } from './must'
import { sessionDb } from './session'

/** The months that a list of the dashboard has something in, newest first. */
export async function listMonths(
  list: 'events' | 'guide' | 'article' | 'albums' | 'notices' | 'media',
  { inTrash = false, owner }: { inTrash?: boolean; owner?: string } = {},
) {
  const db = await sessionDb()
  const rows = must(
    await db.rpc('list_months', {
      ...{ p_list: list, p_trash: inTrash },
      ...(owner && { p_owner: owner }),
    }),
  )
  return rows.map(({ month }) => month)
}
