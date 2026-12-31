import type { Route } from 'next'
import { YakPortrait } from '@/components/art/yak-portrait'
import { Avatar } from '@/components/avatar'
import { Badge, type BadgeTone } from '@/components/badge'
import { IconLink } from '@/components/button'
import { EmailNote } from '@/features/inbox/email-note'
import { emailStates } from '@/features/inbox/queries'
import { hasOwnRights, isAdmin, placeName, type Role } from '@/lib/auth/rights'
import { rightNow } from '@/lib/made-at'
import { formatAgo } from '@/lib/time'
import type { StaffPerson } from './people'
import type { Viewer } from './role-choice'

const tones: Record<Role, BadgeTone> = {
  super_admin: 'brand',
  admin: 'brand',
  maintainer: 'accent',
  lead_writer: 'info',
  writer: 'info',
}

/** The emails to somebody who asked: the answer, and the yes for who was declined before. */
const answer = (userId: string) => `access_answer/${userId}`
const later = (userId: string) => `${answer(userId)}/later`

export async function AccountList({ people, viewer }: { people: StaffPerson[]; viewer: Viewer }) {
  const [now, answers] = await Promise.all([
    rightNow(),
    emailStates(people.flatMap(({ userId }) => [answer(userId), later(userId)])),
  ])
  const seen = ({ userId, confirmed, lastLogin }: StaffPerson) => {
    if (userId === viewer.userId) return 'Now'
    if (!confirmed) return 'Invited'
    return lastLogin ? formatAgo(lastLogin, now) : 'Never'
  }
  return (
    <ul className="-mt-2">
      {people.map((person) => {
        const { userId, name, email, role, rights, writerFrom, status } = person
        const isOwn = userId === viewer.userId
        const isOn = status === 'active' && role
        return (
          <li
            key={userId}
            className="flex flex-wrap items-start gap-3 border-b border-default py-3 last:border-b-0 tablet:grid tablet:grid-cols-[2.5rem_minmax(0,1fr)_9rem_6.5rem_2.5rem] tablet:items-center tablet:gap-4"
          >
            <Avatar art={<YakPortrait tone={isOwn ? 'volt' : 'gray'} />} />
            <div className="grid min-w-0 flex-1 basis-20 grid-cols-1 gap-2 tablet:contents">
              <div className="min-w-0 wrap-anywhere">
                <p className="type-label-lg">{name}</p>
                <p className="type-body-sm text-muted">{email}</p>
                <EmailNote state={answers.get(later(userId)) ?? answers.get(answer(userId))} />
              </div>
              <Badge tone={isOn ? tones[role] : 'neutral'} className="justify-self-start">
                {isOn
                  ? `${placeName({ role, writerFrom })}${hasOwnRights(role, rights) ? ', changed' : ''}`
                  : 'Switched off'}
              </Badge>
              <p className="type-body-md text-muted">
                <span className="sr-only">Last login: </span>
                {seen(person)}
              </p>
            </div>
            {!isOwn && (viewer.role === 'super_admin' || !isAdmin(role)) && (
              <IconLink
                variant="ghost"
                size="md"
                icon="edit"
                label={`Change ${name}`}
                href={`/dashboard/people/${userId}` as Route}
                prefetch={false}
              />
            )}
          </li>
        )
      })}
    </ul>
  )
}
