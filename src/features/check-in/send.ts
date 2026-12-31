import 'server-only'
import { createHash } from 'node:crypto'
import { staffAction } from '@/lib/action'
import { must } from '@/lib/db/must'
import { everyRow } from '@/lib/db/every-row'
import type { SessionDb } from '@/lib/db/session'
import { ticketCode } from '@/lib/links'
import type { Guest } from './guest'
import { sendSchema } from './schema'

const keyOf = (id: string, version: number) =>
  createHash('sha256').update(ticketCode({ id, version })).digest('base64url')

const rowsOf = (db: SessionDb, event: number) =>
  everyRow((from, to) =>
    db
      .from('registrations')
      .select('public_id, link_version, name, state, check_ins(scanned_at, scan_id)')
      .eq('event_id', event)
      .order('id')
      .range(from, to),
  )

/**
 * Saves what a phone kept and answers with the list as it is now. `lost` holds the IDs of scans that
 * could not count, because the person has no seat any more.
 */
export const sendCheckIns = staffAction({
  name: 'check_in.send',
  right: 'events',
  input: sendSchema,
  // Two people with one account at two doors, and a phone that asks for news.
  limit: { max: 300, seconds: 60 },
  run: async ({ values: { event, scans }, db }): Promise<{ guests: Guest[]; lost: string[] }> => {
    const lost: string[] = []
    if (scans.length > 0) {
      const people = new Map(
        (await rowsOf(db, event)).map((row) => [
          keyOf(row.public_id, row.link_version),
          row.public_id,
        ]),
      )
      const known = scans.filter(({ key }) => people.has(key))
      const answers = must(
        await db.rpc('check_ins_send', {
          p_event: event,
          p_scans: known.map(({ id, key, at, undo }) => ({
            person: people.get(key)!,
            scan: id,
            at,
            undo,
          })),
        }),
      )
      const saved = new Set(
        known.filter((_, i) => !['no_seat', 'not_found'].includes(answers[i]!)).map(({ id }) => id),
      )
      lost.push(...scans.filter(({ id, undo }) => !undo && !saved.has(id)).map(({ id }) => id))
    }
    const rows = await rowsOf(db, event)
    return {
      lost,
      guests: rows
        .filter(({ state }) => state === 'seat')
        .map(({ public_id, link_version, name, check_ins }) => ({
          key: keyOf(public_id, link_version),
          name,
          at: check_ins && new Date(check_ins.scanned_at).toISOString(),
          scan: check_ins && check_ins.scan_id,
        })),
    }
  },
})
