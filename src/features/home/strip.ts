import type { ComponentProps } from 'react'
import type { HomeStrip as Strip } from '@/components/cards/home-strip'
import { type EventSummary, registrationChanges, registrationState } from '@/features/events/event'
import { nextEvent } from '@/features/events/timeline'
import { type HomeStrip, isOn } from '@/features/site/site'
import { formatMoment } from '@/lib/time'

const day = 24 * 60 * 60 * 1000

export type StripFacts = {
  strip: HomeStrip
  events: EventSummary[]
  settings: { discordUrl: string; registrationOn: boolean }
}

/** The moments when the clock alone changes the answer of `stripAt`. */
export const stripChanges = ({ strip: { message }, events }: StripFacts) =>
  [message?.startsAt, message?.endsAt, ...events.map(({ startsAt }) => startsAt)]
    .flatMap((time) => (time ? [Date.parse(time)] : []))
    .concat(events.flatMap(registrationChanges))

/** Our own message comes first, then the next event, then the words for "nothing planned". */
export function stripAt(
  now: number,
  { strip: { message, emptyText }, events, settings }: StripFacts,
): ComponentProps<typeof Strip> {
  if (message && isOn(message, now)) {
    return { label: message.label, text: message.text, link: message.button }
  }
  const event = nextEvent(events, now)
  if (!event) {
    const link = { label: 'Join Discord', href: settings.discordUrl }
    return { text: emptyText, shortText: 'No event right now', link }
  }

  const { title, startsAt, registration } = event
  const link = { label: 'See event', href: `/events/${event.slug}` }
  if (now >= Date.parse(startsAt)) {
    const text = `${title} is on now.`
    return { label: 'Live', text, shortText: `${title} is on`, link }
  }

  const state = registrationState(event, now)
  if (settings.registrationOn && (state === 'open' || state === 'closes-soon')) {
    const { closesAt, seatLimit, seatsTaken } = registration
    const closes = Math.min(Date.parse(startsAt), Date.parse(closesAt ?? startsAt))
    const days = Math.ceil((closes - now) / day)
    const seats = seatLimit === null ? 0 : seatLimit - seatsTaken
    const left = seats > 0 ? ` ${seats} ${seats === 1 ? 'seat' : 'seats'} left.` : ''
    return {
      label: days > 1 ? `Closes in ${days} days` : 'Closes soon',
      shortLabel: days > 1 ? `${days} days left` : 'Last day',
      text: `Registration for ${title} is open.${left}`,
      shortText: title,
      link: { ...link, label: 'Save a seat' },
    }
  }
  const starts = formatMoment(startsAt)
  return {
    label: 'Next',
    text: `${title} starts on ${starts}.`,
    shortText: `${title}, ${starts}`,
    link,
  }
}
