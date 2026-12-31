import type { Route } from 'next'
import { ButtonLink } from '@/components/button'

const newTab = { target: '_blank', rel: 'noopener noreferrer' }
/** `_top` makes the browser open the file by itself. Without it Next asks for a page at that address first. */
const file = { target: '_top', prefetch: false }

type Links = { google: string; outlook: string; slug: string }

/** The file works in Apple Calendar, in Outlook on a computer, and everywhere else. */
export function CalendarLinks({ google, outlook, slug }: Links) {
  const choices = [
    { name: 'Google', href: google, ...newTab },
    { name: 'Outlook', href: outlook, ...newTab },
    { name: 'Apple and others', href: `/events/${slug}/calendar.ics`, ...file },
  ]
  return (
    <div role="group" aria-label="Add to your calendar" className="grid grid-cols-1 gap-2">
      <p aria-hidden="true" className="type-label-md">
        Add to your calendar
      </p>
      <div className="flex flex-wrap gap-2">
        {choices.map(({ name, href, ...rest }) => (
          <ButtonLink
            key={name}
            href={href as Route}
            variant="secondary"
            size="md"
            className="grow basis-20"
            {...rest}
          >
            {name}
            {rest.target === '_blank' && <span className="sr-only"> (opens in a new tab)</span>}
          </ButtonLink>
        ))}
      </div>
    </div>
  )
}
