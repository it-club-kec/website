import 'server-only'
import { notFound } from 'next/navigation'
import type { EventKind } from '@/features/events/event'
import { type DesignKey, isDesign } from '@/lib/certificates/designs'
import { unprintable, voices } from '@/lib/certificates/fonts'
import { everyRow } from '@/lib/db/every-row'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import type { Database } from '@/lib/db/types'
import { clubMailbox } from '@/lib/email/mailbox'
import { nepalDay } from '@/lib/time'
import type { MailDay } from './mail-day'
import {
  type BatchState,
  type Group,
  type Kind,
  mostFound,
  type Person,
  type Status,
} from './group'

type Functions = Database['public']['Functions']
/** The types of the database say that nothing in an answer is ever empty. */
type Loose<Row> = { [Name in keyof Row]: Row[Name] | null }

const designOf = (key: string): DesignKey => (isDesign(key) ? key : 'took-part')

function toGroup(row: Loose<Functions['certificate_groups']['Returns'][number]>): Group {
  return {
    id: row.id!,
    kind: row.kind as Kind,
    label: row.label ?? '',
    event: row.event_id
      ? {
          id: row.event_id,
          slug: row.event_slug ?? '',
          kind: (row.event_kind ?? 'other') as EventKind,
        }
      : null,
    title: row.event_title ?? '',
    from: row.starts_on,
    date: row.event_date!,
    projectUrl: row.project_url,
    design: designOf(row.template ?? ''),
    state: row.state as BatchState,
    people: row.people ?? 0,
    ready: row.ready ?? 0,
    sent: row.sent ?? 0,
    waiting: row.waiting ?? 0,
    problems: row.problems ?? 0,
  }
}

/** The groups of a year, or of one event. Newest first. */
export async function groupsOf(where: { year: number } | { event: number }) {
  const db = await sessionDb()
  const wanted = 'year' in where ? { p_year: where.year } : { p_event: where.event }
  return must(await db.rpc('certificate_groups', wanted)).map(toGroup)
}

/** Every year that has a group, newest first. */
export async function groupYears() {
  const db = await sessionDb()
  return [...new Set(must(await db.rpc('certificate_years')).map(({ year }) => year))]
}

/** Past events with people who came and no certificates yet. */
export async function eventsWithout() {
  const db = await sessionDb()
  return must(await db.rpc('certificate_events_open')).map((event) => ({
    id: event.event_id,
    title: event.title,
    startsAt: event.starts_at,
    came: event.came,
  }))
}

export async function findCertificates(words: string) {
  const db = await sessionDb()
  const rows = must(await db.rpc('certificates_find', { p_words: words, p_limit: mostFound + 1 }))
  return rows.map((row) => ({
    id: row.id,
    number: row.public_id,
    name: row.person_name,
    email: row.email as string | null,
    status: row.status as Status,
    group: { id: row.batch_id, title: row.event_title, label: row.label, date: row.event_date },
  }))
}
export type Found = Awaited<ReturnType<typeof findCertificates>>[number]

export async function groupById(id: number) {
  const db = await sessionDb()
  const row = must(
    await db
      .from('certificate_batches')
      .select(
        `id, version, tested_version, accepted_version, kind, label, event_id, event_title, event_date,
        starts_on, project_url, template, id_prefix, length, sentence, signature_ids, subject, message,
        state, event:events(slug, state, deleted_at)`,
      )
      .eq('id', id)
      .maybeSingle(),
  )
  if (!row) return null
  return {
    id: row.id,
    version: row.version,
    /** A test of this version was sent. */
    isTested: row.tested_version === row.version,
    /** An admin said that this test looks right. */
    isAccepted: row.accepted_version === row.version,
    kind: row.kind as Kind,
    label: row.label,
    eventId: row.event_id,
    eventSlug: row.event?.slug ?? null,
    title: row.event_title,
    from: row.starts_on,
    date: row.event_date,
    projectUrl: row.project_url,
    design: designOf(row.template),
    prefix: row.id_prefix,
    length: row.length,
    sentence: row.sentence,
    signatures: row.signature_ids,
    subject: row.subject,
    message: row.message,
    state: row.state as BatchState,
  }
}
export type FullGroup = NonNullable<Awaited<ReturnType<typeof groupById>>>

export async function groupOr404(params: Promise<{ id: string }>) {
  const { id } = await params
  const group = /^\d{1,15}$/.test(id) ? await groupById(Number(id)) : null
  return group ?? notFound()
}

export async function peopleOfGroup(id: number): Promise<Person[]> {
  const db = await sessionDb()
  const rows = await everyRow((from, to) =>
    db.rpc('certificate_people', { p_batch: id }).order('id').range(from, to),
  )
  const all = await voices()
  return rows.map((row) => ({
    id: row.id,
    number: row.public_id,
    name: row.person_name,
    missing: row.status === 'draft' ? unprintable(row.person_name, all) : [],
    email: row.email as string | null,
    version: row.version,
    came: row.came,
    status: row.status as Status,
    statusAt: row.status_at as string | null,
    nextAt: row.next_at as string | null,
  }))
}

export async function signers() {
  const db = await sessionDb()
  return must(await db.rpc('certificate_signers')).map((one) => ({
    id: one.id,
    name: one.signer_name,
    title: one.signer_title,
  }))
}
export type SignerChoice = Awaited<ReturnType<typeof signers>>[number]

/** What an event fills into a new group. Events of the last two years, newest first. */
export async function eventChoices(now: number, also?: number | null) {
  const db = await sessionDb()
  const long = new Date(now - 2 * 365 * 86_400_000).toISOString()
  const rows = must(
    await db
      .from('events')
      .select('id, title, kind, starts_at, ends_at')
      .is('deleted_at', null)
      .or(`starts_at.gte.${long}${also ? `,id.eq.${Number(also)}` : ''}`)
      .order('starts_at', { ascending: false })
      .limit(300),
  )
  return rows.map((row) => {
    const minutes = Math.round((Date.parse(row.ends_at) - Date.parse(row.starts_at)) / 60_000)
    const [first, last] = [row.starts_at, row.ends_at].map((at) => nepalDay(Date.parse(at)))
    const days = Math.round((Date.parse(last!) - Date.parse(first!)) / 86_400_000) + 1
    const hours = Math.round(minutes / 30) / 2
    return {
      id: row.id,
      title: row.title,
      kind: row.kind as EventKind,
      date: last!,
      length:
        days > 1 && minutes >= 24 * 60 ? `${days} days` : hours === 1 ? '1 hour' : `${hours} hours`,
    }
  })
}
export type EventChoice = Awaited<ReturnType<typeof eventChoices>>[number]

export async function testAddresses() {
  const db = await sessionDb()
  const rows = must(
    await db.from('certificate_test_addresses').select('email').order('created_at').limit(20),
  )
  return rows.map(({ email }) => email)
}

export async function mailDay(): Promise<MailDay> {
  const db = await sessionDb()
  const [day] = must(await db.rpc('certificate_mail_day'))
  return day ?? { used: 0, bulk: 0, ahead: 0 }
}

/** How many wait for the next day, and how many the club’s mailbox still takes. Null without one. */
export async function mailboxRest(group: number) {
  const program = clubMailbox()
  if (!program) return null
  const db = await sessionDb()
  const [rest] = must(await db.rpc('gmail_rest', { p_about: 'certificates', p_id: group }))
  return rest ? { ...rest, program } : null
}

/** What an approval is for. The page sends it back, so nobody approves something else than they saw. */
export async function hashOf(group: number) {
  const db = await sessionDb()
  return must(await db.rpc('certificate_batch_hash', { p_batch: group }))
}

/** Who approved, newest first: for one group, or for all of them. */
export async function approvals(group?: number) {
  const db = await sessionDb()
  return must(await db.rpc('signature_uses', { p_batch: group })).map((use) => ({
    at: use.approved_at,
    until: use.expires_at,
    group: { id: use.batch_id, title: use.event_title, label: use.label },
    by: (use.approved_by as string | null) ?? 'Somebody who left',
    amount: use.amount,
  }))
}
