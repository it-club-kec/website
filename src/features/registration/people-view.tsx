import { Yak } from '@/components/art/yak'
import { StateMessage } from '@/components/layout/state-message'
import { siteLink } from '@/lib/links'
import { CopyLink } from './copy-link'
import { emailsOf, peopleOf } from './people'
import { PeopleList } from './people-list'
import { worst, type EmailState } from './person'

/** Everybody who signed up for one event, or how to get the first ones. */
export async function PeopleView({
  event,
}: {
  event: { id: number; slug: string; isPublished: boolean; way: string; isOver: boolean }
}) {
  const { id, slug, isPublished, way, isOver } = event
  const [people, emails] = await Promise.all([peopleOf(id), emailsOf(id)])
  if (people.length > 0) {
    const states = new Map<number, EmailState[]>()
    for (const { person, state } of emails) {
      states.set(person, [...(states.get(person) ?? []), state])
    }
    return (
      <PeopleList
        key={id}
        event={id}
        isOver={isOver}
        people={people.map((person) => ({ ...person, mail: worst(states.get(person.id) ?? []) }))}
      />
    )
  }
  const text = {
    form: isPublished
      ? 'Share the event link to get the first people.'
      : 'People can sign up when the event is published.',
    google: 'People sign up with a Google Form, so their names are there and not here.',
    none: 'Nobody has to sign up for this event. You can still add people.',
  }[way]
  return (
    <div className="border border-default bg-surface">
      <StateMessage title="Nobody has signed up yet" text={text} art={<Yak pose="search" />}>
        {isPublished && way === 'form' && !isOver && (
          <CopyLink href={siteLink(`/events/${slug}`)} />
        )}
      </StateMessage>
    </div>
  )
}
