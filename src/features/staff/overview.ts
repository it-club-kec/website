import 'server-only'
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { registrationState, type EventSummary } from '@/features/events/event'
import { publishedEvents } from '@/features/events/queries'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import { accountIn, areas, type ActivityRow, type Area } from './activity'
import { staffPeople } from './people'

const week = 7 * 24 * 60 * 60 * 1000

function counted(answer: PostgrestSingleResponse<unknown>) {
  must(answer)
  return answer.count ?? 0
}

const only = { count: 'exact', head: true } as const

/** Events that are not over, the next one first, and how many of them take registrations now. */
export async function comingEvents(now: number) {
  const events = (await publishedEvents())
    .filter(({ endsAt }) => Date.parse(endsAt) > now)
    .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))
  const open = events.filter((event) =>
    ['open', 'closes-soon'].includes(registrationState(event, now)),
  )
  return { events, open }
}

export async function registrationNumbers(now: number) {
  const db = await sessionDb()
  const all = () => db.from('registrations').select('*', only).neq('state', 'cancelled')
  const [total, thisWeek] = await Promise.all([
    all(),
    all().gte('created_at', new Date(now - week).toISOString()),
  ])
  return { total: counted(total), thisWeek: counted(thisWeek) }
}

export async function waitingFor({ slug }: EventSummary) {
  const db = await sessionDb()
  return counted(
    await db
      .from('registrations')
      .select('id, events!inner()', only)
      .eq('events.slug', slug)
      .eq('state', 'waiting'),
  )
}

/** How many wait for an answer, and since when the first one waits. */
async function unanswered(table: 'join_requests' | 'messages') {
  const db = await sessionDb()
  const answer = await db
    .from(table)
    .select('created_at', { count: 'exact' })
    .eq('state', 'new')
    .order('created_at')
    .limit(1)
  return { count: counted(answer), since: answer.data?.[0]?.created_at }
}

export async function adminNumbers() {
  const db = await sessionDb()
  const posts = (state: string) =>
    db.from('posts').select('*', only).eq('state', state).is('deleted_at', null)
  const [asking, joining, messages, drafts, toCheck, year, activity] = await Promise.all([
    staffPeople('asking', 0, 1),
    unanswered('join_requests'),
    unanswered('messages'),
    posts('draft'),
    posts('in_review'),
    db
      .from('club_years')
      .select('slug, year_members(count)')
      .eq('state', 'published')
      .order('slug', { ascending: false })
      .limit(1)
      .maybeSingle(),
    activityBefore(undefined, 3),
  ])
  return {
    asking: asking.total,
    joining,
    messages,
    drafts: counted(drafts),
    toCheck: counted(toCheck),
    team: must(year),
    activity,
  }
}

/** Newest first. `before` is the ID of the last line that was shown. */
export async function activityBefore(
  before: number | undefined,
  amount: number,
  { area, text }: { area?: Area; text?: string } = {},
) {
  const db = await sessionDb()
  return must(
    await db.rpc('activity_list', {
      p_before: before,
      p_limit: amount,
      ...(area && { p_tables: [...areas[area].tables], p_actions: [...areas[area].actions] }),
      ...(text && { p_search: text }),
    }),
  ) as ActivityRow[]
}

/** The names of the accounts that some lines are about, by their ID. */
export async function accountNames(rows: ActivityRow[]) {
  const ids = [...new Set(rows.map(accountIn).filter((id) => id !== null))]
  const db = await sessionDb()
  const accounts = must(
    await db.from('staff_accounts').select('user_id, display_name').in('user_id', ids),
  )
  return new Map(accounts.map(({ user_id, display_name }) => [user_id, display_name]))
}

export async function ownPosts(userId: string) {
  const db = await sessionDb()
  return must(
    await db
      .from('posts')
      .select('id, kind, slug, title, state, updated_at, published_at')
      .eq('author', userId)
      .is('deleted_at', null)
      .order('updated_at', { ascending: false })
      .limit(200),
  )
}
