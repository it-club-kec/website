import 'server-only'
import { revalidateTag } from 'next/cache'
import { z } from 'zod'
import { summary, toDraft } from '@/lib/drafts'
import { googleCalendarLink, outlookCalendarLink } from '@/features/events/calendar-file'
import type { Block } from '@/lib/blocks'
import { roleNames, type Role } from '../auth/staff'
import { tags } from '../cache'
import { adminDb } from '../db/admin'
import { askedToComeBack, invitationLetter, invitationSent } from '../db/contacts'
import { must } from '../db/must'
import { invitationEmail } from '../email/invitation'
import type { EmailContent } from '../email/letter'
import { clearGroup, endGroup, forgetContacts, isStopped, sendToGroup } from '../email/group'
import { sendEmail, type Outcome } from '../email/send'
import * as templates from '../email/templates'
import {
  cancelSeatLink,
  feedbackLink,
  leaveContactsLink,
  leaveJoiningListLink,
  newsAgainLink,
  oneClickLeaveLink,
  siteLink,
  ticketLink,
} from '../links'
import { makeCertificates, sendCertificate } from './certificates'
import { smallOf } from '../picture'
import { CloudinaryError, deletePhoto } from '../storage/cloudinary'

/** `lastTry` is true when the queue will not run this job again by itself. */
type Handler = (payload: unknown, lastTry: boolean) => Promise<Outcome>

const nothingToDo = (note: string): Outcome => ({ result: 'done', note })

/** The queue holds IDs only. Each handler reads the row as it is now, so a removed person gets nothing. */
function handler<Payload extends z.ZodType>(
  payload: Payload,
  run: (values: z.output<Payload>, lastTry: boolean) => Promise<Outcome>,
): Handler {
  return async (raw, lastTry) => {
    const { success, data } = payload.safeParse(raw)
    if (!success) return { result: 'failed', note: 'The job holds something unexpected.' }
    return run(data, lastTry)
  }
}

const eventFields =
  `slug, title, summary, place, kind, cover_key, starts_at, ends_at, state, deleted_at,
  cancelled_at, cancel_reason, told:event_told(round, before_starts_at, before_ends_at, before_place)` as const

const eventRow = async (id: number) =>
  must(await adminDb.from('events').select(eventFields).eq('id', id).maybeSingle())
type EventRow = NonNullable<Awaited<ReturnType<typeof eventRow>>>

/** What every email about an event says. Nothing in here belongs to one person. */
function visitOf(event: EventRow) {
  const eventLink = siteLink(`/events/${event.slug}`)
  const entry = { ...event, startsAt: event.starts_at, endsAt: event.ends_at }
  return {
    title: event.title,
    place: event.place,
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    cover: event.cover_key ?? undefined,
    eventLink,
    calendar: {
      google: googleCalendarLink(entry, eventLink),
      outlook: outlookCalendarLink(entry, eventLink),
      file: `${eventLink}/calendar.ics`,
    },
  }
}
const hasStarted = (event: EventRow) => Date.parse(event.starts_at) <= Date.now()
const roundOf = ({ told }: EventRow) => `round-${told?.round ?? 0}`

/** The plan that people knew. */
function beforeOf({ told }: EventRow) {
  if (!told?.before_starts_at || !told.before_ends_at) return undefined
  return {
    startsAt: told.before_starts_at,
    endsAt: told.before_ends_at,
    place: told.before_place ?? '',
  }
}

async function registration(id: number) {
  const row = must(
    await adminDb
      .from('registrations')
      .select(
        `public_id, name, email, state, link_version, reminders, event:events!inner(${eventFields})`,
      )
      .eq('id', id)
      .maybeSingle(),
  )
  if (!row) return null
  const { event } = row
  const link = { id: row.public_id, version: row.link_version }
  return {
    id: row.public_id,
    version: row.link_version,
    email: row.email,
    state: row.state,
    reminders: row.reminders,
    event,
    visit: {
      ...visitOf(event),
      name: row.name,
      cancelLink: cancelSeatLink(link),
      ticketLink: ticketLink(link),
    },
  }
}
type Registration = NonNullable<Awaited<ReturnType<typeof registration>>>

const registrationJob = z.strictObject({ registration: z.int() })

const eventEmail = (
  kind: string,
  states: string[],
  write: (registration: Registration) => EmailContent,
  detail: (registration: Registration) => string | number = () => 1,
) =>
  handler(registrationJob, async (payload, lastTry) => {
    const found = await registration(payload.registration)
    if (!found || found.event.deleted_at || found.event.cancelled_at || hasStarted(found.event)) {
      return nothingToDo('The person or the event is not there any more.')
    }
    if (!states.includes(found.state)) return nothingToDo('Their place changed since then.')
    // Editors hide an event for a moment to correct it. Once it has started, the check above ends the job.
    if (found.event.state !== 'published') {
      return { result: 'later', note: 'The event is hidden right now.' }
    }
    return sendEmail({
      key: `${kind}/${found.id}/${detail(found)}`,
      kind,
      to: found.email,
      content: write(found),
      lastTry,
    })
  })

const reminderTurn = z.strictObject({
  before: z.enum(['3d', '1d', '3h']),
  starts: z.string(),
  due: z.string(),
})
type ReminderTurn = z.output<typeof reminderTurn>
/** The event moved, was cancelled or hidden, or its moment is over. Another time gets its own reminder. */
const isOldTurn = (event: EventRow, { starts }: ReminderTurn) =>
  Date.parse(event.starts_at) !== Date.parse(starts) ||
  Boolean(event.deleted_at || event.cancelled_at) ||
  event.state !== 'published' ||
  hasStarted(event)

const reminder = handler(
  reminderTurn.extend({ registration: z.int() }),
  async ({ registration: id, ...turn }, lastTry) => {
    const found = await registration(id)
    if (!found || isOldTurn(found.event, turn)) return nothingToDo('The event moved or is gone.')
    if (found.state !== 'seat' || !found.reminders.includes(turn.before)) {
      return nothingToDo('This person does not want it any more.')
    }
    return sendEmail({
      key: `reminder/${found.id}/${turn.before}/${Date.parse(turn.starts) / 1000}`,
      kind: 'reminder',
      to: found.email,
      // `due` and not the clock, so a repeat has the same words.
      content: templates.reminder({ ...found.visit, now: Date.parse(turn.due) }),
      lastTry,
    })
  },
)

const eventCancelled = handler(registrationJob, async (payload, lastTry) => {
  const found = await registration(payload.registration)
  if (!found?.event.cancelled_at || found.state === 'cancelled') {
    return nothingToDo('This person is not part of the event any more.')
  }
  return sendEmail({
    key: `event_cancelled/${found.id}/1`,
    kind: 'event_cancelled',
    to: found.email,
    content: cancelledLetter(found.event, found.visit.name),
    lastTry,
  })
})
const cancelledLetter = (event: EventRow, name: string, stopLink?: string) =>
  templates.eventCancelled({
    ...visitOf(event),
    name,
    reason: event.cancel_reason ?? undefined,
    eventsLink: siteLink('/events'),
    stopLink,
  })

const letterOf = async (id: number) =>
  must(
    await adminDb
      .from('event_letters')
      .select('subject, body, audience, created_at')
      .eq('id', id)
      .maybeSingle(),
  )
type Letter = NonNullable<Awaited<ReturnType<typeof letterOf>>>

/** Without links when the event is over or not on the website. */
function staffLetter(
  event: EventRow,
  { subject, body }: Letter,
  person: { name: string; cancelLink?: string; stopLink?: string },
) {
  const isShown = event.state === 'published' && !event.deleted_at && !hasStarted(event)
  return templates.eventLetter({
    name: person.name,
    title: event.title,
    subject,
    body,
    links: isShown
      ? { event: siteLink(`/events/${event.slug}`), cancel: person.cancelLink }
      : undefined,
    stopLink: person.stopLink,
  })
}

/** Also after the event, and when it was taken back: "no event this week" has to arrive. */
const eventLetter = handler(
  z.strictObject({ registration: z.int(), letter: z.int() }),
  async (payload, lastTry) => {
    const [found, letter] = await Promise.all([
      registration(payload.registration),
      letterOf(payload.letter),
    ])
    if (!found || !letter || found.state === 'cancelled') {
      return nothingToDo('This person is not part of the event any more.')
    }
    const { audience, created_at } = letter
    // "You did not get a seat" must not reach somebody who moved up since then.
    if (['seat', 'waiting'].includes(audience) && audience !== found.state) {
      return nothingToDo('Their place changed since then.')
    }
    const { id, email, event, visit } = found
    if (hasStarted(event) && Date.parse(created_at) < Date.parse(event.starts_at)) {
      return nothingToDo('It was written before the event, and the event has started.')
    }
    if (await isStopped(email)) return nothingToDo('This person stopped such emails.')
    return sendEmail({
      key: `event_letter/${id}/${payload.letter}`,
      kind: 'event_letter',
      to: email,
      content: staffLetter(event, letter, visit),
      group: 'bulk',
      lastTry,
    })
  },
)

/** One email after the event. It asks for the answer, and shows the photos when they are published. */
const howWasIt = handler(registrationJob, async (payload, lastTry) => {
  const found = await registration(payload.registration)
  if (found?.state !== 'seat' || found.event.deleted_at || found.event.cancelled_at) {
    return nothingToDo('The person or the event is not there any more.')
  }
  const { id, version, email, event, visit } = found
  const [about, albums, settings] = await Promise.all([
    adminDb.rpc('feedback_about', { p_public_id: id }).then(must),
    adminDb
      .from('albums')
      .select('slug, event:events!inner(slug), photos!inner(media!inner(id))')
      .eq('event.slug', event.slug)
      .eq('state', 'published')
      .is('deleted_at', null)
      .eq('photos.waits', false)
      .eq('photos.media.state', 'ready')
      .is('photos.media.deleted_at', null)
      .limit(1, { referencedTable: 'photos' })
      .then(must),
    adminDb.from('site_settings').select('forms_on').single().then(must),
  ])
  if (event.state !== 'published' || !settings.forms_on) {
    return { result: 'later', note: 'The event is hidden or the forms are off right now.' }
  }
  if (about[0]?.state !== 'open') return nothingToDo('This person cannot answer any more.')
  return sendEmail({
    key: `how_was_it/${id}/1`,
    kind: 'how_was_it',
    to: email,
    content: templates.howWasIt({
      name: visit.name,
      title: visit.title,
      feedbackLink: feedbackLink({ id, version }),
      photosLink: albums[0] && siteLink(`/gallery/${albums[0].slug}`),
    }),
    group: 'bulk',
    lastTry,
  })
})

/** One email to everybody of an event, made by `private.tell`. People are asked for again at each look. */
const groupJob = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('reminder'), ...groupFields(reminderTurn) }),
  z.strictObject({ kind: z.literal('event_changed'), ...groupFields(z.strictObject({})) }),
  z.strictObject({ kind: z.literal('event_cancelled'), ...groupFields(z.strictObject({})) }),
  z.strictObject({
    kind: z.literal('event_letter'),
    ...groupFields(z.strictObject({ letter: z.int() })),
  }),
])
function groupFields<Payload extends z.ZodType>(payload: Payload) {
  return { event: z.int(), end: z.string(), payload, expires: z.string().nullable() }
}

const eventGroup = handler(groupJob, async (job, lastTry) => {
  const key = `${job.kind}/${job.event}/${job.end}`
  const event = await eventRow(job.event)
  if (!event) return endGroup(key, 'The event is not there any more.')
  if (job.kind === 'event_changed' && event.state !== 'published') {
    return { result: 'later', note: 'The event is hidden right now.' }
  }
  if (job.kind === 'reminder' && isOldTurn(event, job.payload)) {
    return endGroup(key, 'The event moved or is gone.')
  }
  const letter = job.kind === 'event_letter' ? await letterOf(job.payload.letter) : null
  const shared = visitOf(event)
  const write = ({ name, stopLink }: { name: string; stopLink: string }) => {
    if (job.kind === 'reminder') {
      const now = Date.parse(job.payload.due)
      return templates.reminder({ ...shared, name, stopLink, now })
    }
    if (job.kind === 'event_changed') {
      const before = beforeOf(event)
      return templates.eventChanged({ ...shared, name, stopLink, before })
    }
    if (job.kind === 'event_cancelled') return cancelledLetter(event, name, stopLink)
    if (!letter) throw new Error('The letter is gone.')
    return staffLetter(event, letter, { name, stopLink })
  }

  const people = must(await adminDb.rpc('group_audience', { p_job: job })) as {
    id: number
    message_key: string
    email: string
    name: string
  }[]
  return sendToGroup({
    key,
    kind: job.kind,
    people: people.map(({ id, email, name, message_key }) => ({
      id,
      email,
      name,
      emailKey: message_key,
    })),
    write,
    alone: async (rest) => {
      const ids = rest.map(({ id }) => id)
      must(await adminDb.rpc('tell_alone', { p_job: job, p_registrations: ids }))
      return { result: 'done' }
    },
    // A letter of staff is news. A new time is something people have to know, and a reminder they asked for.
    mustArrive: job.kind !== 'event_letter',
    isUrgent: job.kind === 'event_changed' || job.kind === 'event_cancelled',
    isLate: () => job.expires !== null && Date.parse(job.expires) <= Date.now(),
    lastTry,
  })
})

const joiningOpen = handler(z.strictObject({ turn: z.uuid() }), async ({ turn }, lastTry) => {
  const [person] = must(await adminDb.rpc('join_tell', { p_turn_id: turn }))
  if (!person) return nothingToDo('This person left the list, or joining closed again.')
  return sendEmail({
    key: `joining_open/${turn}/1`,
    kind: 'joining_open',
    to: person.email,
    content: templates.joiningOpen({
      joinLink: siteLink('/join'),
      leaveLink: leaveJoiningListLink(person.public_id),
    }),
    group: 'bulk',
    lastTry,
  })
})

const joinAnswer = handler(z.strictObject({ join_request: z.int() }), async (payload, lastTry) => {
  const [person, settings] = await Promise.all([
    adminDb
      .from('join_requests')
      .select('name, email, state, reply')
      .eq('id', payload.join_request)
      .maybeSingle()
      .then(must),
    adminDb.from('site_settings').select('discord_url').single().then(must),
  ])
  if (!person || person.state === 'new') return nothingToDo('This request is not there any more.')
  const write = person.state === 'accepted' ? templates.joinAccepted : templates.joinDeclined
  return sendEmail({
    key: `join_answer/${payload.join_request}/1`,
    kind: 'join_answer',
    to: person.email,
    content: write({
      name: person.name,
      reply: person.reply ?? '',
      discordLink: settings.discord_url,
      eventsLink: siteLink('/events'),
    }),
    lastTry,
  })
})

const accessAnswer = handler(
  z.strictObject({ user: z.uuid(), later: z.literal(true).optional() }),
  async ({ user, later }, lastTry) => {
    const [account, login] = await Promise.all([
      adminDb
        .from('staff_accounts')
        .select('display_name, role, status')
        .eq('user_id', user)
        .maybeSingle()
        .then(must),
      adminDb.auth.admin.getUserById(user),
    ])
    const email = login.data.user?.email
    if (!account || account.status === 'pending' || login.error?.status === 404) {
      return nothingToDo('This request is not there any more.')
    }
    if (!email) return { result: 'retry', note: 'The login server did not answer.' }
    const name = account.display_name || 'there'
    return sendEmail({
      key: `access_answer/${user}${later ? '/later' : ''}/1`,
      kind: 'access_answer',
      to: email,
      content:
        account.status === 'active'
          ? templates.accessGiven({
              name,
              role: roleNames[account.role as Role],
              loginLink: siteLink('/login'),
            })
          : templates.accessDeclined({ name, contactLink: siteLink('/contact') }),
      lastTry,
    })
  },
)

const messageReply = handler(z.strictObject({ message: z.int() }), async (payload, lastTry) => {
  const message = must(
    await adminDb.from('messages').select('email, reply').eq('id', payload.message).maybeSingle(),
  )
  if (!message?.reply) return nothingToDo('This message is not there any more.')
  return sendEmail({
    key: `message_reply/${payload.message}/1`,
    kind: 'message_reply',
    to: message.email,
    content: templates.messageReply({ reply: message.reply }),
    lastTry,
  })
})

const newsAgain = handler(z.strictObject({ return: z.int() }), async (payload, lastTry) => {
  const asked = await askedToComeBack(payload.return)
  if (!asked) return nothingToDo('They answered, left again, or 30 days are over.')
  return sendEmail({
    key: `news_again/${payload.return}/1`,
    kind: 'news_again',
    to: asked.email,
    content: templates.newsAgain({ yesLink: newsAgainLink(asked.person, payload.return) }),
    group: 'bulk',
    lastTry,
  })
})

/** Name and address of somebody on staff. Null when the account is gone or switched off. */
async function staffPerson(user: string | null) {
  if (!user) return null
  const [account, login] = await Promise.all([
    adminDb
      .from('staff_accounts')
      .select('display_name, status')
      .eq('user_id', user)
      .maybeSingle()
      .then(must),
    adminDb.auth.admin.getUserById(user),
  ])
  if (login.error && login.error.status !== 404) throw new Error('The login server did not answer.')
  const to = login.data.user?.email
  return account?.status === 'active' && to ? { to, name: account.display_name || 'there' } : null
}

const noteKinds = { fix: 'Fix this', idea: 'Idea', great: 'Great part' } as const

const draftNotes = handler(z.strictObject({ review: z.int() }), async ({ review: id }, lastTry) => {
  const review = must(
    await adminDb
      .from('post_reviews')
      .select('words, reviewer_name, created_at, post:posts!inner(id, title, author, deleted_at)')
      .eq('id', id)
      .maybeSingle(),
  )
  if (!review || review.post.deleted_at) return nothingToDo('The draft is not there any more.')
  const { post } = review
  const [writer, notes] = await Promise.all([
    staffPerson(post.author),
    adminDb
      .from('post_notes')
      .select('kind, words, block')
      .eq('post_id', post.id)
      .is('done_at', null)
      .lte('created_at', review.created_at)
      .order('id')
      .then(must),
  ])
  if (!writer) return nothingToDo('The writer has no account any more.')
  return sendEmail({
    key: `draft_notes/${id}/1`,
    kind: 'draft_notes',
    to: writer.to,
    content: templates.draftNotes({
      name: writer.name,
      title: post.title,
      link: siteLink(`/dashboard/blog/${post.id}`),
      from: review.reviewer_name,
      message: review.words,
      notes: notes.map(({ kind, words, block }) => ({
        kind: noteKinds[kind as keyof typeof noteKinds],
        passage: block ? summary(toDraft(block as Block)) : '',
        text: words,
      })),
    }),
    lastTry,
  })
})

const invitation = handler(z.strictObject({ letter: z.int() }), async (payload, lastTry) => {
  const letter = await invitationLetter(payload.letter)
  if (!letter || letter.event.is_cancelled || Date.parse(letter.event.starts_at) <= Date.now()) {
    return endGroup(`invitation/${payload.letter}`, 'The event is cancelled, over or gone.')
  }
  if (!letter.event.is_public) return { result: 'later', note: 'The event is hidden right now.' }
  return sendToGroup({
    key: `invitation/${payload.letter}`,
    kind: 'invitation',
    people: letter.people.map(({ id, person, name, email }) => ({
      id,
      name,
      email,
      stopLink: leaveContactsLink(person),
      oneClickLink: oneClickLeaveLink(person),
    })),
    write: (person) => invitationEmail(letter, person),
    onSent: (ids) => invitationSent(payload.letter, ids),
    isLate: () => Date.parse(letter.event.starts_at) <= Date.now(),
    lastTry,
  })
})

const articleLive = handler(z.strictObject({ post: z.int() }), async ({ post: id }, lastTry) => {
  const post = must(
    await adminDb
      .from('posts')
      .select('slug, title, kind, state, author, deleted_at')
      .eq('id', id)
      .maybeSingle(),
  )
  if (!post || post.deleted_at || post.state !== 'published') {
    return nothingToDo('The article is not on the site any more.')
  }
  const writer = await staffPerson(post.author)
  if (!writer) return nothingToDo('The writer has no account any more.')
  return sendEmail({
    key: `article_live/${id}/1`,
    kind: 'article_live',
    to: writer.to,
    content: templates.articleLive({
      name: writer.name,
      title: post.title,
      link: siteLink(`/${post.kind === 'guide' ? 'guides' : 'blog'}/${post.slug}`),
    }),
    lastTry,
  })
})

const deleteFile = handler(
  z.strictObject({
    bucket: z.enum(['certificates', 'signatures', 'site', 'gallery', 'incoming', 'people', 'cvs']),
    path: z.string().min(1),
  }),
  async ({ bucket, path }) => {
    const other = bucket === 'people' ? path.replace(/\.webp$/, '-cut.webp') : smallOf(path)
    const { error } = await adminDb.storage.from(bucket).remove([...new Set([path, other])])
    // Somebody may have asked for it, and a signed file must not stay either, so it never gives up.
    return error
      ? { result: 'later', note: 'The file storage did not answer.' }
      : { result: 'done' }
  },
)

const deletePhotoFiles = handler(z.strictObject({ path: z.string().min(1) }), async ({ path }) => {
  try {
    await deletePhoto(path)
    return { result: 'done' }
  } catch (error) {
    if (!(error instanceof CloudinaryError)) throw error
    // Somebody may have asked for it, so it never gives up.
    return { result: 'later', note: error.message }
  }
})

/** Joining opened or closed by itself in the database. Nobody saved anything, so the pages do not know. */
const refreshSite = handler(z.strictObject({}), async () => {
  revalidateTag(tags.site(), 'max')
  return { result: 'done' }
})

/** News about an email that was faster than our own answer from Resend. */
const resendWebhook = handler(
  z.strictObject({ source: z.literal('resend'), delivery_id: z.string() }),
  async ({ delivery_id }, lastTry) => {
    const isKnown = must(await adminDb.rpc('email_webhook_again', { p_delivery_id: delivery_id }))
    if (isKnown) return { result: 'done' }
    const note = 'This email is not from here.'
    return lastTry ? nothingToDo(note) : { result: 'retry', note }
  },
)

/** Everything the database puts in the queue. A kind that is not here fails with a clear note. */
export const handlers: Record<string, Handler> = {
  'email.seat': eventEmail('seat', ['seat'], ({ visit }) => templates.seatSaved(visit)),
  'email.waiting': eventEmail('waiting', ['waiting'], ({ visit }) =>
    templates.onWaitingList(visit),
  ),
  'email.free_seat': eventEmail('free_seat', ['seat'], ({ visit }) => templates.seatFree(visit)),
  'email.event_changed': eventEmail(
    'event_changed',
    ['seat', 'waiting'],
    ({ visit, state, event }) =>
      templates.eventChanged({ ...visit, before: beforeOf(event), waiting: state === 'waiting' }),
    ({ event }) => roundOf(event),
  ),
  'email.event_cancelled': eventCancelled,
  'email.reminder': reminder,
  'email.event_letter': eventLetter,
  'email.how_was_it': howWasIt,
  'email.group': eventGroup,
  'email.group_clear': handler(z.strictObject({ group: z.int() }), ({ group }) =>
    clearGroup(group),
  ),
  'email.group_contacts': handler(z.strictObject({}), forgetContacts),
  'email.draft_notes': draftNotes,
  'email.article_live': articleLive,
  'email.joining_open': joiningOpen,
  'email.join_answer': joinAnswer,
  'email.message_reply': messageReply,
  'email.invitation': invitation,
  'email.news_again': newsAgain,
  'certificates.make': handler(z.strictObject({ approval: z.uuid() }), makeCertificates),
  'email.certificate': handler(
    z.strictObject({ certificate: z.int(), version: z.int() }),
    sendCertificate,
  ),
  'email.access_answer': accessAnswer,
  'files.delete': deleteFile,
  'photos.delete': deletePhotoFiles,
  'site.refresh': refreshSite,
  'webhook.resend': resendWebhook,
}
