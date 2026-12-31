import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { database, sql } from './sql'

/**
 * The settings and the strip on Home are one row each, and everybody on this database shares them.
 * One test file at a time may change them. `putBack` returns every value and lets go, also after
 * a test failed. The lock ends by itself when a test run dies.
 */
export async function borrowSettings() {
  const command = ['exec', '-i', database, 'psql', '-U', 'postgres', '-Atq']
  const session = spawn('docker', command, { stdio: ['pipe', 'pipe', 'ignore'] })
  session.stdin.write("select pg_advisory_lock(hashtext('tests: settings'));\n")
  await once(session.stdout, 'data')

  const tables = ['site_settings', 'home_strip'] as const
  const before = tables.map((table) => ({
    table,
    row: sql(`select to_jsonb(t) - '{id,version,updated_at}'::text[] from public.${table} t`),
  }))
  const waiting =
    sql(`select string_agg(quote_literal(public_id), ',') from public.join_waiting_list
    where told_at is null`)
  const lastJob = sql(`select coalesce(max(id), 0) from private.jobs`)

  return function putBack() {
    try {
      for (const { table, row } of before) {
        const names = Object.keys(JSON.parse(row) as object).join(', ')
        sql(`update public.${table} set (${names}) = (select ${names}
          from jsonb_populate_record(null::public.${table}, '${row.replaceAll("'", "''")}'))`)
      }
      sql(
        `delete from private.jobs where id > ${lastJob} and kind in ('email.joining_open', 'site.refresh')`,
      )
      if (waiting) {
        sql(`update public.join_waiting_list set told_at = null where public_id in (${waiting})`)
      }
    } finally {
      session.stdin.end()
    }
  }
}
