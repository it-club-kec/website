import 'server-only'
import { emailStates, type EmailState } from '@/features/inbox/queries'
import { must } from '@/lib/db/must'
import { sessionDb, type SessionDb } from '@/lib/db/session'
import type { Tables } from '@/lib/db/types'
import { mostFound } from '@/lib/search-schema'
import { toNepalInput } from '@/lib/time'
import { interests, type Interest } from './schema'

export type JoinRequest = {
  id: number
  name: string
  email: string
  about: string
  message: string
  phone: string
  hasCv: boolean
  createdAt: string
}
export type AnsweredRequest = JoinRequest & {
  accepted: boolean
  reply: string
  decidedAt: string
  emailState: EmailState | undefined
}

const order = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth']

/** 'Second semester. Likes Code, Events.' */
function aboutPerson({
  semester,
  interests: likes,
}: {
  semester: number | null
  interests: string[]
}) {
  const names = likes.map((key) => interests[key as Interest]).filter(Boolean)
  return [
    semester && `${order[semester - 1]} semester.`,
    names.length > 0 && `Likes ${names.join(', ')}.`,
  ]
    .filter(Boolean)
    .join(' ')
}

const columns =
  'id, name, email, semester, interests, message, state, reply, created_at, decided_at, cv, phone' as const
const atOnce = 30

type RequestRow = Pick<
  Tables<'join_requests'>,
  'id' | 'name' | 'email' | 'semester' | 'interests' | 'message' | 'created_at' | 'cv' | 'phone'
>
type AnsweredRow = RequestRow & Pick<Tables<'join_requests'>, 'state' | 'reply' | 'decided_at'>

const readRequest = (row: RequestRow): JoinRequest => ({
  id: row.id,
  name: row.name,
  email: row.email,
  about: aboutPerson(row),
  message: row.message,
  phone: row.phone ?? '',
  hasCv: Boolean(row.cv),
  createdAt: row.created_at,
})

async function readAnswered(rows: AnsweredRow[]) {
  const states = await emailStates(rows.map(({ id }) => `join_answer/${id}`))
  return rows.map((row): AnsweredRequest => ({
    ...readRequest(row),
    accepted: row.state === 'accepted',
    reply: row.reply ?? '',
    decidedAt: row.decided_at ?? row.created_at,
    emailState: states.get(`join_answer/${row.id}`),
  }))
}

export async function findRequests(words: string) {
  const db = await sessionDb()
  const rows = must(await db.rpc('requests_find', { p_words: words, p_limit: mostFound }))
  return {
    found: rows[0]?.total ?? 0,
    requests: rows.filter(({ state }) => state === 'new').map(readRequest),
    answered: await readAnswered(rows.filter(({ state }) => state !== 'new')),
  }
}

/** Who waits longest comes first. When one is answered, the next one moves up. */
export async function newRequests() {
  const db = await sessionDb()
  const rows = must(
    await db.from('join_requests').select(columns).eq('state', 'new').order('id').limit(atOnce),
  )
  return rows.map(readRequest)
}

export async function answeredRequests(before?: number) {
  const db = await sessionDb()
  let query = db.from('join_requests').select(columns).neq('state', 'new')
  if (before) query = query.lt('id', before)
  const rows = must(await query.order('id', { ascending: false }).limit(atOnce + 1))
  const shown = rows.slice(0, atOnce)
  return {
    rows: await readAnswered(shown),
    next: rows.length > atOnce ? shown.at(-1)?.id : undefined,
  }
}

export type JoiningPlan = { opens: string; closes: string; text: string }

export async function joiningNow(db?: SessionDb) {
  const row = must(
    await (db ?? (await sessionDb()))
      .from('site_settings')
      .select('joining_open, joining_opens_at, joining_closes_at, joining_closed_text, version')
      .single(),
  )
  const plan: JoiningPlan = {
    opens: toNepalInput(row.joining_opens_at),
    closes: toNepalInput(row.joining_closes_at),
    text: row.joining_closed_text,
  }
  return { isOpen: row.joining_open, version: row.version, plan }
}

/** A page of the waiting list, the first person first. */
export async function waitingPeople(from: number, most: number) {
  const db = await sessionDb()
  const answer = await db
    .from('join_waiting_list')
    .select('email, created_at, told_at', { count: 'exact' })
    .order('created_at')
    .order('public_id')
    .range(from, from + most - 1)
  // Asking for more than there is, is an error for this service and an empty page for us.
  if (answer.error?.code === 'PGRST103') return { people: [], total: 0 }
  const people = must(answer).map(({ email, created_at, told_at }, index) => ({
    number: from + index + 1,
    email,
    askedAt: created_at,
    told: told_at !== null,
  }))
  return { people, total: answer.count ?? 0 }
}
export type WaitingPerson = Awaited<ReturnType<typeof waitingPeople>>['people'][number]

export async function findWaiting(words: string) {
  const db = await sessionDb()
  const rows = must(await db.rpc('waiting_find', { p_words: words, p_limit: mostFound }))
  const people = rows.map(({ place, email, created_at, told_at }): WaitingPerson => ({
    number: place,
    email,
    askedAt: created_at,
    told: told_at !== null,
  }))
  return { people, found: rows[0]?.total ?? 0 }
}
