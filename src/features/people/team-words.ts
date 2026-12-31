import type { YakStyle } from '@/components/art/yak-style'

/** What the pages and forms of the team share. It has no Zod, because the browser gets it. */

export type Place = { year: string; title: string; group: string }

/** What the form of a person holds. `photoId` is '' without a photo. */
export type PersonWords = YakStyle & {
  name: string
  photoId: string
  quote: string
  github: string
  linkedin: string
  email: string
  places: Place[]
}

export type StaffYear = {
  id: number
  slug: string
  name: string
  isLive: boolean
  version: number
  people: number
}

/** `list` with the item at `from` moved one place, or the same list at its edge. */
export function movedBy<T>(list: T[], from: number, step: 1 | -1) {
  const to = from + step
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}
