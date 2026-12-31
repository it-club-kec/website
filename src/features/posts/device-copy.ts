import { readText } from '@/components/writer/unread'
import { beforeLogOut, loggedOut } from '@/lib/log-out-event'
import type { PostWords } from './draft'

/** Words that are not on the server yet. `base` is what the server had when the work began. */
export type DeviceCopy = { name: string; at: number; words: PostWords; base: PostWords }

const start = 'itclub:words:'
const month = 30 * 24 * 60 * 60 * 1000
/** Somebody logged out here. A page that is closing must not bring their words back. */
const gone = new Set<string>()

/** The cover of an old row can be null, so only a missing value counts as broken. */
function isWords(value: PostWords | undefined, like: PostWords) {
  if (!value || !Object.keys(like).every((name) => name in value)) return false
  const { blocks, markdown } = readText(value.blocks)
  return Array.isArray(blocks) && (markdown === undefined || typeof markdown === 'string')
}

/** The person is part of it, because a whole lab can share one computer. */
export const placeOf = (person: string, kind: string, id: number | null) =>
  `${start}${person}:${kind}:${id ?? 'new'}:`

const names = () => {
  try {
    return Object.keys(localStorage).filter((name) => name.startsWith(start))
  } catch {
    return []
  }
}
function read(name: string): Partial<Omit<DeviceCopy, 'name'>> {
  try {
    return (JSON.parse(localStorage.getItem(name) ?? '') as Partial<DeviceCopy> | null) ?? {}
  } catch {
    return {}
  }
}

/**
 * Every open page keeps its own copy, so two tabs never write over each other. While a page is open
 * it holds a lock with its number, and nobody is offered its words. Call the answer when it goes.
 */
export function holdPage(page: string) {
  const { promise, resolve } = Promise.withResolvers<void>()
  navigator.locks?.request(page, () => promise).catch(() => {})
  return resolve
}
async function openPages() {
  const held = (await navigator.locks?.query().catch(() => null))?.held ?? []
  return new Set(held.map(({ name }) => name))
}

/** What pages that are closed now left for this place, the newest first. */
export async function readCopies(place: string, like: PostWords, own: string) {
  const open = await openPages()
  return names()
    .filter((name) => name.startsWith(place))
    .flatMap((name): DeviceCopy[] => {
      const page = name.slice(place.length)
      if (page === own || open.has(page)) return []
      const { at = 0, words, base } = read(name)
      try {
        if (isWords(words, like) && isWords(base, like)) {
          return [{ name, at, words: words!, base: base! }]
        }
      } catch {
        // Broken, so it goes.
      }
      dropCopy(name)
      return []
    })
    .toSorted((a, b) => b.at - a.at)
}

/** False when there is no room, or when the browser stores nothing. */
export function writeCopy(name: string, copy: Pick<DeviceCopy, 'words' | 'base'>) {
  if ([...gone].some((person) => name.startsWith(`${start}${person}:`))) return false
  try {
    localStorage.setItem(name, JSON.stringify({ at: Date.now(), ...copy }))
    return true
  } catch {
    return false
  }
}

export function dropCopy(name: string) {
  try {
    localStorage.removeItem(name)
  } catch {
    // Then there is none.
  }
}

/** `ask`: does another tab hold something that is not saved? `out`: this person logged out. */
type Message = { ask: string } | { unsaved: string } | { out: string }
/** Between the tabs of this browser. A tab never hears itself. */
let others: BroadcastChannel | null = null
const answers = new Map<string, () => void>()
/** From now on this tab answers the others. It never stops listening. */
export function hearOtherTabs() {
  if (others || typeof BroadcastChannel === 'undefined') return
  others = new BroadcastChannel('itclub:log-out')
  others.onmessage = ({ data }: MessageEvent<Message>) => {
    if ('ask' in data) {
      const isSaved = window.dispatchEvent(new Event(beforeLogOut, { cancelable: true }))
      if (!isSaved) others?.postMessage({ unsaved: data.ask } satisfies Message)
    } else if ('unsaved' in data) answers.get(data.unsaved)?.()
    else {
      forget(data.out)
      window.dispatchEvent(new Event(loggedOut))
      // What that person wrote still stands here, and the next person could save it as their own.
      location.reload()
    }
  }
}
/** A tab that sleeps does not answer, so nobody waits long for it. */
export function isUnsavedElsewhere() {
  hearOtherTabs()
  return new Promise<boolean>((resolve) => {
    if (!others) return resolve(false)
    const question = crypto.randomUUID()
    const end = (isUnsaved: boolean) => {
      answers.delete(question)
      resolve(isUnsaved)
    }
    answers.set(question, () => end(true))
    others.postMessage({ ask: question } satisfies Message)
    setTimeout(() => end(false), 250)
  })
}

const copiesOf = (person: string) => names().filter((name) => name.startsWith(`${start}${person}:`))
export const hasCopies = (person: string) => copiesOf(person).length > 0

/** For "Log out". The next page has to be loaded from scratch. */
export function forgetCopies(person: string) {
  forget(person)
  hearOtherTabs()
  others?.postMessage({ out: person } satisfies Message)
}
function forget(person: string) {
  gone.add(person)
  copiesOf(person).forEach(dropCopy)
}

/** Nobody looks for the words of somebody who never comes back. */
export function sweepCopies() {
  for (const name of names()) {
    if (Date.now() - (read(name).at ?? 0) > month) dropCopy(name)
  }
}

/** Written here and not in `lib/time`, because public pages load everything in there that is used. */
export const timeOf = ({ at }: DeviceCopy) =>
  new Date(at).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kathmandu',
  })
