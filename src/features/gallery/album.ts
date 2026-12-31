import type { EventKind } from '@/features/events/event'
import type { Picture } from '@/lib/picture'

export type AlbumSummary = {
  slug: string
  title: string
  /** A day without a time, such as '2026-11-14'. */
  heldOn: string
  kind: EventKind | null
  photoCount: number
  cover: Picture | null
}

export type Album = Omit<AlbumSummary, 'photoCount' | 'cover'> & {
  /** Its own sentence, or that of its event. */
  summary: string
  event: { slug: string; title: string; summary: string } | null
  photos: Picture[]
}
