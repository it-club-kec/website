import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { must } from './must'

const atOnce = 1000

/** The database gives at most 1000 rows for one question. Sort by something unique in `ask`. */
export async function everyRow<Row>(
  ask: (from: number, to: number) => PromiseLike<PostgrestSingleResponse<Row[]>>,
) {
  const rows: Row[] = []
  for (;;) {
    const more = must(await ask(rows.length, rows.length + atOnce - 1))
    rows.push(...more)
    if (more.length < atOnce) return rows
  }
}
