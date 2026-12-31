import type { ShownBlock } from '@/lib/blocks-shown'

export type LinkButton = { label: string; href: string }

export type SitePage = { slug: string; title: string; theme: string; blocks: ShownBlock[] }

export type Notice = {
  id: number
  title: string
  message: string
  button: LinkButton | null
  startsAt: string
  endsAt: string
}

export type StripMessage = {
  label: string | null
  text: string
  button: LinkButton | null
  startsAt: string | null
  endsAt: string | null
}
export type HomeStrip = { message: StripMessage | null; emptyText: string }

/** A missing time means no limit on that side. */
export const isOn = (
  { startsAt, endsAt }: { startsAt: string | null; endsAt: string | null },
  now: number,
) => (!startsAt || now >= Date.parse(startsAt)) && (!endsAt || now < Date.parse(endsAt))
