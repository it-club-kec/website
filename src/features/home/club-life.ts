import type { SitePicture } from '@/features/media/picture'

/** A picture in "Life in the club". One from an album leads to it. */
export type LifePicture = SitePicture & { album: { slug: string; title: string } | null }

export const lifePlaces = ['Large photo', 'Small photo, top', 'Small photo, bottom'] as const

/** What staff chose stays in its place. The free places get the first of the others, each one once. */
export function fillPlaces<T extends { id: number }>(chosen: (T | null)[], latest: T[]) {
  const used = new Set(chosen.map((picture) => picture?.id))
  const rest = latest.filter(({ id }) => !used.has(id))
  return lifePlaces.map((_, place) => chosen[place] ?? rest.shift() ?? null)
}
