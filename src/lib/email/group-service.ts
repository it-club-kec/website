import 'server-only'
import { env } from '../env'
import type { EmailContent } from './letter'
import { plainAddress } from './mime'
import { loggedMail } from './provider'
import { replyTo } from './reply-to'

/**
 * `busy`: nothing happened, ask again in a moment. `unclear`: it may have happened.
 * `no_access`: our key or domain. `refused`: Resend said no, and will again.
 */
export class GroupProblem extends Error {
  constructor(
    readonly state: 'busy' | 'unclear' | 'no_access' | 'refused',
    readonly note: string,
  ) {
    super(note)
  }
}

/** `stopped`: a person cancelled it at Resend, or it says a word that its documentation does not know. */
export type BroadcastState = 'draft' | 'going' | 'sent' | 'stopped'
const states = new Map<unknown, BroadcastState>(
  Object.entries({
    draft: 'draft',
    scheduled: 'going',
    queued: 'going',
    sending: 'going',
    sent: 'sent',
  }),
)

export type GroupPerson = { email: string; name: string }

/** What a group email needs from an email service: "segments", "contacts" and "broadcasts" at Resend. */
export type GroupService = {
  segments: () => Promise<{ id: string; name: string }[]>
  addSegment: (name: string) => Promise<string>
  removeSegment: (id: string) => Promise<void>
  /** Starts to add them all at once, and gives the ID to ask how it goes. */
  addPeople: (segment: string, people: GroupPerson[]) => Promise<string>
  isAdded: (id: string) => Promise<'yes' | 'not yet' | 'failed'>
  peopleIn: (segment: string) => Promise<{ email: string; hasStopped: boolean }[]>
  takeOut: (segment: string, email: string) => Promise<void>
  drafts: () => Promise<{ id: string; name: string }[]>
  addDraft: (segment: string, name: string, content: EmailContent) => Promise<string>
  removeDraft: (id: string) => Promise<void>
  send: (id: string) => Promise<void>
  stateOf: (id: string) => Promise<BroadcastState>
  hasStopped: (email: string) => Promise<boolean>
  forget: (email: string) => Promise<void>
}

/** Resend puts the name into the HTML as it is, so only letters may pass. Empty means "Hi there". */
export function plainFirstName(name: string) {
  const letters = name.normalize('NFC').replace(/[^\p{L}\p{M}\u200c\u200d’. -]/gu, ' ')
  const [first = ''] = letters.trim().split(/\s+/)
  const isName = !first.endsWith('.') && [...first].length > 2 && [...first].length <= 30
  return isName ? first : ''
}

type Json = Record<string, unknown>
const text = (value: unknown) => (typeof value === 'string' ? value : '')

export function resendGroups({
  apiKey,
  url = 'https://api.resend.com',
  limitMs = 10_000,
}: {
  apiKey: string
  url?: string
  limitMs?: number
}): GroupService {
  async function call(method: string, path: string, body?: Json | FormData): Promise<Json> {
    let response: Response
    try {
      response = await fetch(`${url}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          ...(body && !(body instanceof FormData) && { 'Content-Type': 'application/json' }),
        },
        body: body instanceof FormData ? body : body && JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(limitMs),
      })
    } catch {
      throw new GroupProblem('unclear', 'Resend did not answer in time.')
    }
    const answer = (await response.json().catch(() => null)) as Json | null
    const { status, ok } = response
    if (ok && answer) return answer
    const note =
      `Resend answered ${status} ${/^[a-z_]{1,60}$/.exec(text(answer?.name))?.[0] ?? ''}`.trim()
    if (status === 429) throw new GroupProblem('busy', note)
    if (status === 401 || status === 403) throw new GroupProblem('no_access', note)
    if (ok || status >= 500) throw new GroupProblem('unclear', note)
    throw new GroupProblem('refused', note)
  }
  const idIn = (answer: Json) => {
    if (!text(answer.id)) throw new GroupProblem('unclear', 'Resend answered without an ID.')
    return text(answer.id)
  }
  /** For things that may be gone already. */
  const quietly = (work: Promise<unknown>) =>
    work.then(
      () => {},
      (error: unknown) => {
        if (!(error instanceof GroupProblem && error.note.includes('404'))) throw error
      },
    )
  async function every(path: string) {
    const rows: Json[] = []
    // Never more than 1,000 contacts, so this ends also when the service counts wrong.
    for (let page = 0; page < 20; page += 1) {
      const after = page ? `&after=${encodeURIComponent(text(rows.at(-1)?.id))}` : ''
      const { data, has_more } = await call('GET', `${path}?limit=100${after}`)
      if (!Array.isArray(data)) throw new GroupProblem('unclear', 'Resend sent no list.')
      rows.push(...(data as Json[]))
      if (!has_more || !data.length) break
    }
    return rows
  }
  const named = (rows: Json[]) =>
    rows.map((row) => ({ id: text(row.id), name: text(row.name), status: text(row.status) }))
  const at = encodeURIComponent

  return {
    segments: async () => named(await every('/segments')),
    addSegment: async (name) => idIn(await call('POST', '/segments', { name })),
    removeSegment: (id) => quietly(call('DELETE', `/segments/${at(id)}`)),
    addPeople: async (segment, people) => {
      // An odd address stays out, and that person gets the email alone.
      const lines = people
        .filter(({ email }) => plainAddress(email))
        .map(({ email, name }) => `"${email}","${plainFirstName(name)}"`)
      const form = new FormData()
      const file = new Blob([['email,first_name', ...lines, ''].join('\n')], { type: 'text/csv' })
      form.set('file', file, 'people.csv')
      form.set('column_map', JSON.stringify({ email: 'email', first_name: 'first_name' }))
      form.set('segments', JSON.stringify([{ id: segment }]))
      return idIn(await call('POST', '/contacts/imports', form))
    },
    isAdded: async (id) => {
      const { status } = await call('GET', `/contacts/imports/${at(id)}`)
      if (status === 'completed') return 'yes'
      return status === 'failed' ? 'failed' : 'not yet'
    },
    peopleIn: async (segment) =>
      (await every(`/segments/${at(segment)}/contacts`)).map((row) => ({
        email: text(row.email).toLowerCase(),
        hasStopped: row.unsubscribed === true,
      })),
    takeOut: (segment, email) =>
      quietly(call('DELETE', `/contacts/${at(email)}/segments/${at(segment)}`)),
    drafts: async () =>
      named(await every('/broadcasts')).filter(({ status }) => status === 'draft'),
    addDraft: async (segment, name, { subject, html, text }) =>
      idIn(
        await call('POST', '/broadcasts', {
          segment_id: segment,
          from: env.EMAIL_FROM,
          reply_to: replyTo('events'),
          name,
          subject,
          html,
          text,
        }),
      ),
    removeDraft: (id) => quietly(call('DELETE', `/broadcasts/${at(id)}`)),
    send: async (id) => void (await call('POST', `/broadcasts/${at(id)}/send`, {})),
    stateOf: async (id) =>
      states.get((await call('GET', `/broadcasts/${at(id)}`)).status) ?? 'stopped',
    hasStopped: async (email) =>
      call('GET', `/contacts/${at(email)}`).then(
        ({ unsubscribed }) => unsubscribed === true,
        (error: unknown) => {
          if (error instanceof GroupProblem && error.note.includes('404')) return false
          throw error
        },
      ),
    forget: (email) => quietly(call('DELETE', `/contacts/${at(email)}`)),
  }
}

/** For development and tests: everything works at once, and `loggedMail` shows an email for each person. */
function logGroups(): GroupService {
  const inside = new Map<string, GroupPerson[]>()
  const names = new Map<string, string>()
  const letters = new Map<string, { segment: string; content: EmailContent; name: string }>()
  let count = 0
  const made = (kind: string) => `log-${kind}-${(count += 1)}-${Date.now()}`
  return {
    segments: async () => [...names].map(([id, name]) => ({ id, name })),
    addSegment: async (name) => {
      const id = made('segment')
      names.set(id, name)
      return id
    },
    removeSegment: async (id) => void (names.delete(id), inside.delete(id)),
    addPeople: async (segment, people) => {
      inside.set(segment, people)
      return made('import')
    },
    isAdded: async () => 'yes',
    peopleIn: async (segment) =>
      (inside.get(segment) ?? []).map(({ email }) => ({ email, hasStopped: false })),
    takeOut: async (segment, email) =>
      void inside.set(segment, inside.get(segment)?.filter((one) => one.email !== email) ?? []),
    drafts: async () => [],
    addDraft: async (segment, name, content) => {
      const id = made('broadcast')
      letters.set(id, { segment, name, content })
      return id
    },
    removeDraft: async (id) => void letters.delete(id),
    send: async (id) => {
      const letter = letters.get(id)
      letters.delete(id)
      if (!letter) return
      const { segment, name, content } = letter
      const people = inside.get(segment) ?? []
      const kind = name.split('/')[0] ?? ''
      loggedMail.push(...people.map(({ email }) => ({ key: name, kind, to: email, ...content })))
      console.warn(
        JSON.stringify({ level: 'info', action: 'email.group', key: name, people: people.length }),
      )
    },
    stateOf: async (id) => (letters.has(id) ? 'draft' : 'sent'),
    hasStopped: async () => false,
    forget: async () => {},
  }
}

export const groupService: GroupService =
  env.EMAIL_PROVIDER === 'resend' ? resendGroups({ apiKey: env.RESEND_API_KEY ?? '' }) : logGroups()
