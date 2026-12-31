import 'server-only'
import { createHash } from 'node:crypto'
import { adminDb } from '../db/admin'
import { leaveContacts } from '../db/contacts'
import { must } from '../db/must'
import { logProblem } from '../log'
import { GroupProblem, groupService as service } from './group-service'
import { type EmailContent, groupEmail } from './letter'
import { dailyEmails, sendEmail, type Outcome } from './send'

export type Person = {
  id: number
  email: string
  name: string
  /** The key of the email this person would get alone. */
  emailKey?: string
  /** For the link in the email. It opens a page with a button. */
  stopLink?: string
  /** For the button of the mail program. It works at once. */
  oneClickLink?: string
}

type Group = {
  id: number
  step:
    | 'filling'
    | 'ready'
    | 'sending'
    | 'sent'
    | 'cleared'
    | 'dropped'
    | 'unknown'
    /** Another group is on its way. */
    | 'busy'
    | 'off'
  segment: string | null
  import: string | null
  broadcast: string | null
  hash: string | null
  minutes: number
  /** Segments of groups that ended a moment ago. */
  resting: string[]
  /** Only when "busy" because two groups rest: their IDs, the oldest first, and the emails of today. */
  rests?: number[]
  used?: number
}

/** Our segments start with this, so nobody touches one that a person made at Resend. */
const ours = 'website: '
/** Then everybody gets their own email, as far as the day allows. */
const longestMinutes = 60
/** So many get urgent news alone when no segment is free. 10 of the day stay for seats, like in `private.tell`. */
const shortGroup = 40
const keptToday = 10

const save = async (
  id: number,
  step?: Group['step'],
  more: { segment?: string; import?: string; broadcast?: string; hash?: string } = {},
) =>
  must(
    await adminDb.rpc('group_save', {
      p_id: id,
      p_step: step,
      p_segment: more.segment,
      p_import: more.import,
      p_broadcast: more.broadcast,
      p_hash: more.hash,
    }),
  )
const peopleOf = async (id: number) =>
  must(await adminDb.rpc('group_people', { p_id: id })) as string[]
const soon = (note: string): Outcome => ({ result: 'soon', note })

/** The segment with everybody in it. Null while the service is still working. */
async function fill(group: Group, key: string, people: Person[]) {
  let { segment, import: added } = group
  if (!segment) {
    // The plan has 3 segments. Whatever a group before us left behind goes first, but not one that still rests.
    for (const { id, name } of await service.segments()) {
      if (name.startsWith(ours) && !group.resting.includes(id)) await service.removeSegment(id)
    }
    segment = await service.addSegment(`${ours}${key}`)
    await save(group.id, undefined, { segment })
  }
  if (!added) {
    // Doing this twice changes nothing: the same people in the same segment.
    const planned = new Set(await peopleOf(group.id))
    added = await service.addPeople(
      segment,
      people.filter(({ email }) => planned.has(email.toLowerCase())),
    )
    await save(group.id, undefined, { import: added })
  }
  const state = await service.isAdded(added)
  if (state === 'failed') throw new GroupProblem('refused', 'Resend could not add the people.')
  return state === 'yes' ? segment : null
}

/** They pressed the link of Resend and its webhook never told us. They leave the contact list too. */
async function stop(email: string) {
  must(await adminDb.rpc('group_stop', { p_address: email, p_stopped: true }))
  await leaveContacts(email)
}

/** Only who should get it now, and only who really is in the segment. The others come back as "left out". */
async function sortOut(group: Group, segment: string, wanted: Set<string>) {
  const inside = await service.peopleIn(segment)
  const planned = await peopleOf(group.id)
  const gets = new Set<string>()
  for (const { email, hasStopped } of inside) {
    if (hasStopped) await stop(email)
    else if (wanted.has(email) && planned.includes(email)) gets.add(email)
    else await service.takeOut(segment, email)
  }
  const out = planned.filter((email) => !gets.has(email))
  if (out.length) must(await adminDb.rpc('group_leave', { p_id: group.id, p_addresses: out }))
  return gets.size
}

/** One draft with exactly these words. A draft alone sends nothing, so an extra one does no harm. */
async function draft(group: Group, segment: string, key: string, content: EmailContent) {
  const hash = createHash('sha256').update(JSON.stringify(content)).digest('hex')
  if (group.broadcast && group.hash === hash) return group.broadcast
  for (const { id, name } of await service.drafts()) {
    if (name === key) await service.removeDraft(id)
  }
  const broadcast = await service.addDraft(segment, key, content)
  await save(group.id, undefined, { broadcast, hash })
  return broadcast
}

/** Goes on where the last run stopped. The true answer means "it is sent". */
async function work(
  group: Group,
  key: string,
  people: Person[],
  write: () => EmailContent,
  isLate: () => boolean,
  isSlow: () => boolean,
): Promise<true | Outcome> {
  let { step, segment } = group
  if (step === 'sending' && group.broadcast) {
    // We asked to send, and never heard the answer. Only the broadcast itself knows.
    const state = await service.stateOf(group.broadcast)
    if (state === 'stopped') return { result: 'unknown', note: 'The broadcast was stopped.' }
    if (state !== 'draft') return true
    await save(group.id, 'ready')
    step = 'ready'
  }
  if (step === 'filling') {
    segment = await fill(group, key, people)
    if (!segment) return soon('Resend is still adding the people.')
    await save(group.id, 'ready')
  }
  if (!segment) throw new GroupProblem('refused', 'The segment is missing.')
  if (isSlow()) return soon('Resend is slow.')
  const count = await sortOut(
    group,
    segment,
    new Set(people.map(({ email }) => email.toLowerCase())),
  )
  if (!count || isLate()) {
    await save(group.id, 'dropped')
    return { result: 'done', note: count ? 'It is too late for this email.' : 'Nobody is left.' }
  }
  if (isSlow()) return soon('Resend is slow.')
  const broadcast = await draft(group, segment, key, write())
  if (isSlow()) return soon('Resend is slow.')
  await save(group.id, 'sending')
  try {
    await service.send(broadcast)
  } catch (error) {
    // A clear "no". An unclear answer stays at "sending", and the next run looks at the broadcast.
    if (error instanceof GroupProblem && error.state !== 'unclear') await save(group.id, 'ready')
    throw error
  }
  return true
}

/** Frees the segment of the oldest group that Resend has sent. `isForced`: then the oldest goes in any case. */
async function makeRoom(rests: number[], isForced: boolean) {
  const groups: Group[] = []
  for (const id of rests) {
    const group = must(await adminDb.rpc('group_get', { p_id: id })) as Group
    if (group.broadcast && (await service.stateOf(group.broadcast)) === 'sent') {
      await release(group)
      return true
    }
    groups.push(group)
  }
  const [oldest] = groups
  if (!isForced || !oldest) return false
  logProblem('email.group', { group: oldest.id, note: 'Its segment went before "sent".' })
  await release(oldest)
  return true
}

/** An unclear group stays unclear, also without its segment. */
async function release({ id, step, segment }: Group) {
  if (segment) await service.removeSegment(segment)
  await save(id, step === 'sent' ? 'cleared' : undefined, { segment: '' })
}

const worst = ['unknown', 'failed', 'later', 'quota', 'retry', 'soon', 'done'] as const

/**
 * One email to many people, outside the 100 of the day. Call it again with the same `key` until it says
 * "done", each time with everybody who should still get it: people can leave while it is on its way.
 * Nobody gets it twice, and it holds nothing that belongs to one person.
 */
export async function sendToGroup({
  key,
  kind,
  people,
  write,
  onSent = async () => {},
  alone,
  mustArrive = false,
  isUrgent = false,
  isLate = () => false,
  lastTry = false,
}: {
  key: string
  kind: string
  people: Person[]
  /** For the group it is called with the words that Resend fills in. */
  write: (person: { name: string; stopLink: string }) => EmailContent
  onSent?: (ids: number[]) => Promise<unknown>
  /** For everybody the group did not reach, in one step. Without it the same words go to them alone. */
  alone?: (people: Person[]) => Promise<Outcome>
  /** Also to people who stopped emails to groups: then they get it alone. */
  mustArrive?: boolean
  /** It never waits for the segment of another group. */
  isUrgent?: boolean
  isLate?: () => boolean
  lastTry?: boolean
}): Promise<Outcome> {
  if (!people.length) return endGroup(key, 'Nobody should get it any more.')
  const start = Date.now()
  // The worker has 50 seconds, and each question to Resend can take 10 of them.
  const isSlow = () => Date.now() - start > 8_000
  const keyOf = ({ id, emailKey }: Person) => emailKey ?? `${key}/${id}`
  const list = people.map((person) => ({ key: keyOf(person), email: person.email }))
  const begin = async () =>
    must(await adminDb.rpc('group_begin', { p_key: key, p_kind: kind, p_people: list })) as Group
  let group = await begin()
  if (group.step === 'busy' && group.rests) {
    const today = (group.used ?? 0) + people.length
    if (isUrgent && alone && people.length <= shortGroup && today <= dailyEmails.all - keptToday) {
      const outcome = await alone(people)
      if (outcome.result === 'done') await onSent(people.map(({ id }) => id))
      return outcome
    }
    try {
      if (!(await makeRoom(group.rests, isUrgent))) return soon('Resend is still sending.')
    } catch (error) {
      if (!(error instanceof GroupProblem)) throw error
      return soon(error.note)
    }
    group = await begin()
  }
  if (group.step === 'off') return { result: 'later', note: 'Emails are switched off.' }
  if (group.step === 'busy') return soon('Another group is on its way.')
  if (['filling', 'ready', 'sending'].includes(group.step)) {
    let answer: true | Outcome
    try {
      const words = () => write({ name: groupEmail.name, stopLink: groupEmail.stopLink })
      answer = await work(group, key, people, words, isLate, isSlow)
    } catch (error) {
      if (!(error instanceof GroupProblem)) throw error
      const { state, note } = error
      const isOver = group.minutes >= longestMinutes
      const now = must(await adminDb.rpc('group_get', { p_id: group.id })) as Group
      if (now.step === 'sending') {
        if (!isOver) return soon(note)
        answer = { result: 'unknown', note }
      } else if (state !== 'refused' && !isOver) {
        return state === 'no_access' ? { result: 'later', note, isForAll: true } : soon(note)
      } else {
        logProblem('email.group', { kind, note })
        await save(group.id, 'dropped')
        answer = { result: 'done', note }
      }
    }
    if (answer !== true && answer.result === 'soon') return answer
    if (answer === true) await save(group.id, 'sent')
    else if (answer.result === 'unknown') await save(group.id, 'unknown')
    if (isLate()) return { result: 'done', note: 'It is too late for this email.' }
  }

  const reached = new Set(await peopleOf(group.id))
  const now = must(await adminDb.rpc('group_get', { p_id: group.id })) as Group
  // Nobody sends again what may have arrived. Whoever was never in the segment still gets theirs.
  const isSent = ['sent', 'cleared', 'unknown'].includes(now.step)
  const hasIt = (person: Person) => isSent && reached.has(person.email.toLowerCase())
  const others = people.filter((person) => !hasIt(person))
  const stopped = new Set(
    others.length && !mustArrive
      ? must(await adminDb.rpc('group_stopped', { p_addresses: others.map(({ email }) => email) }))
      : [],
  )
  const wantsNone = ({ email }: Person) => stopped.has(email.toLowerCase())
  const done = people.filter((person) => hasIt(person) || wantsNone(person)).map(({ id }) => id)
  if (done.length) await onSent(done)

  const outcomes: Outcome[] = []
  const rest = others.filter((person) => !wantsNone(person))
  if (alone && rest.length) {
    outcomes.push(await alone(rest))
    if (outcomes[0]?.result === 'done') await onSent(rest.map(({ id }) => id))
  }
  for (const person of alone ? [] : rest) {
    if (isSlow()) {
      outcomes.push(soon('Some people still get theirs alone.'))
      break
    }
    const outcome = await sendEmail({
      key: keyOf(person),
      kind,
      to: person.email,
      content: write({ name: person.name, stopLink: person.stopLink ?? '' }),
      group: 'bulk',
      lastTry,
      headers: person.oneClickLink
        ? {
            'List-Unsubscribe': `<${person.oneClickLink}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined,
    })
    outcomes.push(outcome)
    if (outcome.result === 'done') await onSent([person.id])
    if (outcome.result === 'quota' || outcome.result === 'later') break
  }
  const isWaiting = outcomes.some(({ result }) => !['done', 'failed', 'unknown'].includes(result))
  if (now.step === 'unknown' && !isWaiting) {
    return { result: 'unknown', note: 'The group may have it. Look at the broadcast at Resend.' }
  }
  return (
    outcomes.sort((a, b) => worst.indexOf(a.result) - worst.indexOf(b.result))[0] ?? {
      result: 'done',
    }
  )
}

/** They pressed "Stop these emails", so they get no news, also not alone. */
export const isStopped = async (email: string) =>
  must(await adminDb.rpc('group_stopped', { p_addresses: [email] })).length > 0

/**
 * Their own yes after a stop. The contact at Resend goes too, because it remembers the stop, and the next
 * group makes it new. Safe to repeat.
 */
export async function startGroupEmails(email: string) {
  await service.forget(email)
  must(await adminDb.rpc('group_stop', { p_address: email, p_stopped: false }))
}

/** For a group that is not needed any more. Otherwise it stops every other group for half an hour. */
export async function endGroup(key: string, note: string): Promise<Outcome> {
  must(await adminDb.rpc('group_end', { p_key: key }))
  return { result: 'done', note }
}

/** Longer than any broadcast to 1,000 people should need. */
const mostRestingMinutes = 6 * 60

/** The segment goes, the people stay contacts for a month, so the link to stop keeps working. */
export async function clearGroup(id: number): Promise<Outcome> {
  const group = must(await adminDb.rpc('group_get', { p_id: id })) as Group | null
  if (group?.step !== 'sent' || !group.segment) return { result: 'done' }
  try {
    // Resend does not say if a queued email still needs its segment, so only "sent" is safe.
    const state = group.broadcast ? await service.stateOf(group.broadcast) : 'sent'
    if (state === 'going' && group.minutes < mostRestingMinutes) {
      return { result: 'later', note: 'Resend is still sending.' }
    }
    if (state === 'stopped' || state === 'draft') {
      await save(id, 'unknown')
      logProblem('email.group', { group: id, note: 'The broadcast was stopped.' })
      await release({ ...group, step: 'unknown' })
      return { result: 'unknown', note: 'The broadcast was stopped. Look at it at Resend.' }
    }
    await service.removeSegment(group.segment)
  } catch (error) {
    if (!(error instanceof GroupProblem)) throw error
    // The next group removes it too.
    if (group.minutes < mostRestingMinutes) return { result: 'later', note: error.note }
  }
  await save(id, 'cleared')
  return { result: 'done' }
}

/** Contacts are gone from Resend 35 days after their last group email. Who stopped there stays stopped here. */
export async function forgetContacts(): Promise<Outcome> {
  const end = Date.now() + 25_000
  for (const email of must(await adminDb.rpc('group_contacts_old', {})) as string[]) {
    if (Date.now() > end) break
    try {
      if (await service.hasStopped(email)) {
        await stop(email)
      }
      await service.forget(email)
    } catch (error) {
      if (error instanceof GroupProblem) return { result: 'later', note: error.note }
      throw error
    }
    must(await adminDb.rpc('group_contact_gone', { p_address: email }))
  }
  return { result: 'done' }
}
