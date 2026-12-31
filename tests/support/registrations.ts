import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { database, sql, tag } from './sql'

/** Every row these helpers make holds this word, so the clean-up finds them and nothing else. */
export const mine = `jobs${tag()}`
export const address = (name = tag()) => `${name}@${mine}.example.test`

/**
 * The queue and the day's email count belong to everyone on this database, so only one run at a time
 * may hold them. In Vitest `queue.ts` does it for all files. The lock ends by itself if a run dies.
 */
export async function holdQueue() {
  const command = ['exec', '-i', database, 'psql', '-U', 'postgres', '-Atq']
  const session = spawn('docker', command, { stdio: ['pipe', 'pipe', 'ignore'] })
  session.stdin.write("select pg_advisory_lock(hashtext('tests: queue'));\n")
  await once(session.stdout, 'data')
  return () => void session.stdin.end()
}

/** For `set`: a reminder goes out for these. */
export const tomorrow = {
  starts_at: `now() + interval '20 hours'`,
  ends_at: `now() + interval '22 hours'`,
}

type EventSettings = {
  seats?: number | null
  waitingList?: boolean
  /** SQL for any other column, such as { closes_at: "now() - interval '1 hour'" }. */
  set?: Record<string, string>
}

export function makeEvent({ seats = null, waitingList = false, set = {} }: EventSettings = {}) {
  const slug = `${mine}-${tag()}`
  const values: Record<string, string> = {
    slug: `'${slug}'`,
    title: `'Made up event'`,
    place: `'Computer lab'`,
    kind: `'talk'`,
    starts_at: `now() + interval '5 days'`,
    ends_at: `now() + interval '6 days'`,
    registration: `'form'`,
    state: `'published'`,
    seat_limit: String(seats),
    waiting_list: String(waitingList),
    ...set,
  }
  const id = Number(
    sql(`insert into public.events (${Object.keys(values).join(',')})
      values (${Object.values(values).join(',')}) returning id`),
  )
  return { id, slug }
}

export function makePlace(event: number, { state = 'seat', name = 'Test Person' } = {}) {
  const email = address()
  const [id = '', publicId = ''] =
    sql(`insert into public.registrations (request_id, event_id, name, email, state)
      values ('${randomUUID()}', ${event}, '${name.replaceAll("'", "''")}', '${email}', '${state}')
      returning id, public_id`).split('|')
  if (state === 'seat') {
    sql(`update public.event_seats set taken = taken + 1 where event_id = ${event}`)
  }
  return { id: Number(id), publicId, email }
}

/** What `private.reminders_queue` makes for the reminder of one day before. */
export function reminderFor(registration: number) {
  const [starts = '', due = ''] = sql(`select to_json(e.starts_at) #>> '{}',
    to_json(e.starts_at - interval '1 day') #>> '{}'
    from public.events e join public.registrations g on g.event_id = e.id
    where g.id = ${registration}`).split('|')
  return { registration, before: '1d', starts, due }
}

/** Jobs of these tests come first in the queue, so a worker with `most` takes no job of anyone else. */
export function queue(kind: string, payload: object, { repeatSafe = true } = {}) {
  const key = `${mine}/${tag()}`
  sql(`select private.enqueue('${kind}', '${key}', '${JSON.stringify(payload)}', 1,
    '2001-01-01'::timestamptz, null, ${repeatSafe})`)
  return key
}

type Job = {
  state: string
  attempts: number
  last_error: string | null
  locked_until: string | null
  run_at: string
  waits_for_quota: boolean
  way: string
}
export const job = (key: string) =>
  JSON.parse(
    sql(`select row_to_json(j) from private.jobs j where idempotency_key = '${key}'`),
  ) as Job

export const dueNow = (key: string) =>
  sql(`update private.jobs set run_at = '2001-01-01' where idempotency_key = '${key}'`)

export const emailState = (to: string) =>
  sql(`select state from private.email_messages where address = '${to}' order by id`)

export function usedToday() {
  const [used = 0, bulk = 0] = sql(`select used, bulk from private.email_quota
    where day = (now() at time zone 'UTC')::date`)
    .split('|')
    .map(Number)
  return { used, bulk }
}

/** The day's count is shared with everyone on this database, so tests give back what they used. */
export function giveBackQuota(used: number, bulk = 0) {
  sql(`update private.email_quota set used = greatest(used - ${used}, 0),
    bulk = greatest(bulk - ${bulk}, 0) where day = (now() at time zone 'UTC')::date`)
}

/** What my own rows took of the day. Ask before `removeMine`. */
export function takenByMine() {
  const [used = 0, bulk = 0] = sql(`select count(*), count(*) filter (where bulk)
    from private.email_messages where address like '%@${mine}.example.test' and way = 'resend'
      and state <> 'failed' and first_try_at >= date_trunc('day', now(), 'UTC')`)
    .split('|')
    .map(Number)
  return { used, bulk }
}

/** The counters that `triedBefore` in server.ts filled. */
export const limitKeys: string[] = []

/** Only rows that hold `mine`, or belong to an event that does. */
export function removeMine() {
  const events = `(select id from public.events where slug like '${mine}-%')`
  if (limitKeys.length) sql(`delete from private.rate_limits where key in (${limitKeys.join()})`)
  sql(`delete from private.jobs where idempotency_key like '${mine}/%'
      or payload ->> 'registration' in (select id::text from public.registrations where event_id in ${events})
      or (kind = 'email.invitation' and payload ->> 'letter' in (select id::text from private.contact_letters where event_id in ${events}))
      or payload ->> 'turn' in (select turn_id::text from public.join_waiting_list where email like '%@${mine}.example.test')
      or payload ->> 'join_request' in (select id::text from public.join_requests where email like '%@${mine}.example.test')
      or payload ->> 'message' in (select id::text from public.messages where email like '%@${mine}.example.test');
    delete from private.jobs where kind = 'webhook.resend' and payload ->> 'delivery_id' like '${mine}%';
    delete from private.webhook_events where delivery_id like '${mine}%';
    delete from private.jobs where payload ->> 'event' in (select id::text from public.events where slug like '${mine}-%');
    delete from private.email_messages where address like '%@${mine}.example.test';
    delete from private.email_suppressions where address like '%@${mine}.example.test';
    delete from private.group_contacts where address like '%@${mine}.example.test';
    delete from private.group_stops where address like '%@${mine}.example.test';
    delete from private.email_groups where group_key like '%${mine}%' or group_key like any (select '%/' || id || '/%' from public.events where slug like '${mine}-%');
    delete from public.registrations where event_id in ${events};
    delete from public.events where slug like '${mine}-%';
    delete from public.join_requests where email like '%@${mine}.example.test';
    delete from public.join_waiting_list where email like '%@${mine}.example.test';
    delete from private.contacts where email like '%@${mine}.example.test';
    delete from public.messages where email like '%@${mine}.example.test'`)
}
