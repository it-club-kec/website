import type { Route } from 'next'
import { ButtonLink } from '@/components/button'
import { Row, Rows } from '@/components/dashboard/row'
import { TextLink } from '@/components/link'
import { formatAgoInside } from '@/lib/time'
import type { inboxPeople, ListedMessage } from './staff'

export const messagesPath = '/dashboard/inbox/messages'

export function MessageRows({
  rows,
  openId,
  people,
  now,
}: {
  rows: ListedMessage[]
  openId?: number
  people: Awaited<ReturnType<typeof inboxPeople>>
  now: number
}) {
  const names = new Map(people.map(({ user_id, name }) => [user_id, name]))
  return (
    <Rows>
      {rows.map(({ id, name, start, state, assignedTo, createdAt }) => {
        const href = `${messagesPath}/${id}#message` as Route
        const isOpen = id === openId
        const given = assignedTo ? `, given to ${names.get(assignedTo) ?? 'someone'}` : ''
        const text = `${name}, ${formatAgoInside(createdAt, now)}${given}`
        return state === 'new' ? (
          <Row
            key={id}
            strong
            icon="mail"
            title={<span className="line-clamp-2">{start}</span>}
            text={text}
          >
            <ButtonLink
              href={href}
              prefetch={false}
              variant="secondary"
              size="md"
              aria-current={isOpen ? 'true' : undefined}
              aria-label={`${isOpen ? 'Reading' : 'Open'} the message from ${name}`}
            >
              {isOpen ? 'Reading' : 'Open'}
            </ButtonLink>
          </Row>
        ) : (
          <Row
            key={id}
            icon="check-circle"
            title={
              <TextLink
                look="inline"
                href={href}
                prefetch={false}
                aria-current={isOpen ? 'true' : undefined}
              >
                {start}
              </TextLink>
            }
            text={`${state === 'done' ? 'Done' : 'Answered'}, ${text}`}
          />
        )
      })}
    </Rows>
  )
}
