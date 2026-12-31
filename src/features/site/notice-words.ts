/** What the pages and forms for notices and the strip share. It has no Zod, because the browser gets it. */

export type NoticeWords = {
  title: string
  message: string
  button: string
  link: string
  /** Nepal time, like '2027-02-14T10:30'. */
  starts: string
  ends: string
}
export type NoticeState = 'draft' | 'published'
export type NoticeStatus = 'draft' | 'planned' | 'on' | 'ended'

export function noticeStatus(
  { state, startsAt, endsAt }: { state: NoticeState; startsAt: string; endsAt: string },
  now: number,
): NoticeStatus {
  if (state === 'draft') return 'draft'
  if (now < Date.parse(startsAt)) return 'planned'
  return now < Date.parse(endsAt) ? 'on' : 'ended'
}

export const statusLooks = {
  draft: { label: 'Draft', tone: 'warning' },
  planned: { label: 'Planned', tone: 'info' },
  on: { label: 'On now', tone: 'success' },
  ended: { label: 'Ended', tone: 'neutral' },
} as const

/** 'event' is the next event, 'own' a message of the club, and 'nothing' hides the strip. */
export type StripShows = 'event' | 'own' | 'nothing'
export type StripWords = {
  shows: StripShows
  label: string
  message: string
  button: string
  link: string
  starts: string
  ends: string
  emptyText: string
}
