/**
 * A person with a seat, as the phone knows them: a name and `key`, the hash of the code on their ticket.
 * `scan` is the ID of the scan that checked them in, also if another phone made it.
 */
export type Guest = { key: string; name: string; at: string | null; scan: string | null }

/** Something that happened at the door. The phone makes the ID, so the server takes each one once. */
export type Scan = { id: string; key: string; at: string; undo: boolean }

/** The last list of the server with everything that waits on this phone. */
export function withScans(guests: readonly Guest[], scans: readonly Scan[]): Guest[] {
  if (scans.length === 0) return [...guests]
  const now = new Map(guests.map((guest) => [guest.key, guest]))
  for (const { id, key, at, undo } of scans) {
    const guest = now.get(key)
    if (!guest) continue
    if (undo && guest.scan === id) now.set(key, { ...guest, at: null, scan: null })
    if (!undo && !guest.scan) now.set(key, { ...guest, at, scan: id })
  }
  return guests.map((guest) => now.get(guest.key)!)
}

/** Who still has to come stands first, because staff look for them. */
export const atTheDoor = (guests: readonly Guest[]) =>
  [...guests].sort(
    (a, b) =>
      Number(a.at !== null) - Number(b.at !== null) ||
      a.name.localeCompare(b.name, undefined, { numeric: true }),
  )

const plain = (text: string) =>
  text
    .normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

export const named = (guests: readonly Guest[], search: string) => {
  const words = plain(search).split(/\s+/).filter(Boolean)
  return guests.filter(({ name }) => words.every((word) => plain(name).includes(word)))
}

/** The names that more than one person has. */
export function sameNames(guests: readonly Guest[]) {
  const seen = new Set<string>()
  return new Set(
    guests
      .map(({ name }) => plain(name))
      .filter((name) => (seen.has(name) ? true : (seen.add(name), false))),
  )
}
export const hasSameName = (names: ReadonlySet<string>, { name }: Guest) => names.has(plain(name))

/** What a QR code of ours looks like. Everything else is a code of someone else. */
export const isTicketCode = (text: string) => /^[\w-]{22}$/.test(text)

export async function keyOf(code: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code))
  return btoa(String.fromCharCode(...new Uint8Array(hash)))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}
