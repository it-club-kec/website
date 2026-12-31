import { yakFile } from '@/lib/public-env'
import type { Guest, Scan } from './guest'

/*
 * What this phone keeps, in the browser's own database:
 * - `lists`: names and hashes of one event, so check-in works without internet. Gone after the event.
 * - `scans`: what the server does not have yet. It holds no name, and only an answer removes it.
 */
export type SavedList = { event: number; endsAt: string; guests: Guest[] }
type WaitingScan = Scan & { event: number }

const cacheName = (event: number) => `check-in-${event}`
const pagePath = (event: number) => `/dashboard/events/${event}/check-in`

function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('check-in', 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore('lists', { keyPath: 'event' })
      // The number keeps the order in which things happened.
      request.result.createObjectStore('scans', { autoIncrement: true })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('blocked'))
  })
}

/** Resolves when the phone has written it, not before. */
async function inStore<Answer>(
  name: 'lists' | 'scans',
  mode: IDBTransactionMode,
  work: (store: IDBObjectStore) => IDBRequest<Answer> | void,
) {
  const db = await open()
  try {
    return await new Promise<Answer | undefined>((resolve, reject) => {
      const step = db.transaction(name, mode)
      const request = work(step.objectStore(name))
      step.oncomplete = () => resolve(request?.result)
      step.onerror = () => reject(step.error)
      step.onabort = () => reject(step.error)
    })
  } finally {
    db.close()
  }
}

const isOver = ({ endsAt }: SavedList) => Date.parse(endsAt) <= Date.now()

/** Nothing after the event, also when this phone had no chance yet to erase it. */
export async function savedList(event: number) {
  const list = await inStore<SavedList | undefined>('lists', 'readonly', (lists) =>
    lists.get(event),
  )
  return list && !isOver(list) ? list : undefined
}

export const saveList = (list: SavedList) =>
  inStore('lists', 'readwrite', (lists) => void lists.put(list))

const allScans = async () =>
  (await inStore<WaitingScan[]>('scans', 'readonly', (scans) => scans.getAll())) ?? []

/** The events that this phone has something for, each once. */
export const eventsWithScans = async () => [
  ...new Set((await allScans()).map(({ event }) => event)),
]

export async function waitingScans(event: number) {
  return (await allScans())
    .filter((scan) => scan.event === event)
    .map(({ id, key, at, undo }): Scan => ({ id, key, at, undo }))
}

export const keepScan = (event: number, scan: Scan) =>
  inStore('scans', 'readwrite', (scans) => void scans.add({ ...scan, event }))

/** The server has these now. A scan and its undo have the same ID, so both values count. */
export const forgetScans = (sent: readonly Scan[]) => {
  const done = new Set(sent.map(({ id, undo }) => `${id} ${undo}`))
  return inStore('scans', 'readwrite', (scans) => {
    const request = scans.openCursor()
    request.onsuccess = () => {
      const row = request.result
      if (!row) return
      const { id, undo } = row.value as WaitingScan
      if (done.has(`${id} ${undo}`)) row.delete()
      row.continue()
    }
  })
}

/** Removes names and the saved page. Scans that were not sent stay, or the check-in would be lost. */
async function forgetEvent(event: number) {
  await inStore('lists', 'readwrite', (lists) => void lists.delete(event))
  await globalThis.caches?.delete(cacheName(event))
  const worker = await navigator.serviceWorker?.getRegistration(pagePath(event))
  if (worker?.scope.endsWith(pagePath(event))) await worker.unregister()
}

/** `everything` is for a phone where nobody is logged in any more. */
export async function forgetLists({ everything = false } = {}) {
  const lists = (await inStore<SavedList[]>('lists', 'readonly', (lists) => lists.getAll())) ?? []
  const old = lists.filter((list) => everything || isOver(list))
  for (const { event } of old) await forgetEvent(event)
}

const sameSite = (address: string) => {
  const { origin, pathname } = new URL(address)
  return origin === location.origin && /^\/(_next\/static|art)\/|^\/icons\.svg$/.test(pathname)
}

/** Keeps the page itself, so it opens without internet too, for example when the phone closed it. */
export async function keepPage(event: number) {
  // While developing, the files of a page change without a new name.
  // eslint-disable-next-line no-restricted-syntax -- a fixed word in the code of the browser, no setting
  if (process.env.NODE_ENV !== 'production' || !navigator.serviceWorker) return
  const cache = await caches.open(cacheName(event))
  const loaded = performance.getEntriesByType('resource').map(({ name }) => name)
  const linked = [...document.querySelectorAll('script[src], link[rel="stylesheet"]')].map(
    (part) => (part as HTMLScriptElement).src || (part as HTMLLinkElement).href,
  )
  const files = [...new Set([...loaded, ...linked])].filter(sameSite)
  await Promise.all([pagePath(event), yakFile('happy'), ...files].map((file) => cache.add(file)))
  await navigator.serviceWorker.register('/check-in-worker.js', { scope: pagePath(event) })
  await navigator.storage?.persist?.()
}
