import { Badge } from '@/components/badge'
import { Box } from '@/components/dashboard/box'
import { EmailNote } from '@/features/inbox/email-note'
import { usualAnswers } from '@/lib/email/usual-answers'
import { formatDay } from '@/lib/time'
import { CvLink } from './cv-link'
import { PersonLine } from './person-line'
import type { AnsweredRequest } from './staff'

export const usualWords = { accept: usualAnswers.accepted, decline: usualAnswers.declined }

export function AnsweredList({ people }: { people: AnsweredRequest[] }) {
  return (
    <Box title="Answered">
      <ul className="-mt-2">
        {people.map((person) => (
          <li
            key={person.id}
            className="grid grid-cols-1 gap-2 border-b border-default py-4 last:border-b-0 last:pb-0"
          >
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
                <h3 className="type-label-lg">{person.name}</h3>
                <PersonLine person={person} />
              </div>
              <Badge tone={person.accepted ? 'success' : 'neutral'}>
                {person.accepted ? 'Accepted' : 'Declined'}
              </Badge>
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <p className="type-body-sm text-muted">{formatDay(person.decidedAt)}</p>
              <EmailNote state={person.emailState} />
              {person.hasCv && <CvLink id={person.id} name={person.name} />}
            </div>
          </li>
        ))}
      </ul>
    </Box>
  )
}
