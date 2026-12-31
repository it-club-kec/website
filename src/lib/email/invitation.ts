import type { InvitationLetter } from '../db/contacts'
import { siteLink } from '../links'
import type { EmailContent } from './letter'
import { eventInvitation, hackathonInvitation } from './templates'

const ofDristi = ['hackathon', 'ctf', 'games', 'festival']

/** The words of staff in the look of the event. The preview, the test and the real email are all made here. */
export function invitationEmail(
  { subject, words, event }: InvitationLetter,
  { name, stopLink }: { name: string; stopLink: string },
): EmailContent {
  const facts = {
    name,
    stopLink,
    words,
    title: event.title,
    place: event.place,
    startsAt: event.starts_at,
    endsAt: event.ends_at,
    eventLink: siteLink(`/events/${event.slug}`),
  }
  const content = ofDristi.includes(event.kind)
    ? hackathonInvitation(facts)
    : eventInvitation({ ...facts, cover: event.cover_key ?? undefined })
  return { ...content, subject }
}
