import type { Route } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Badge } from '@/components/badge'
import { DateTile } from '@/components/date-tile'
import { ExternalLink } from '@/components/link'
import { Icon } from '@/components/icon'
import { groupPage } from './addresses'
import { badgeOf, type Group, groupLine, progressOf } from './group'

export const eventAddress = (id: number) => `/dashboard/events/${id}` as Route

/** The event, the repository, or nothing. */
export function GroupLink({
  event,
  projectUrl,
  words = 'Event page',
}: {
  event: number | null
  projectUrl: string | null
  words?: string
}) {
  if (!event && !projectUrl) return null
  const isGitHub = projectUrl && /(^|\.)github\.com$/.test(new URL(projectUrl).hostname)
  return (
    <span className="relative inline-flex min-h-6 items-center gap-2 type-body-sm">
      <Icon name="link" size="sm" />
      {event ? (
        <Link href={eventAddress(event)} className="underline underline-offset-4 touch-target">
          {words}
        </Link>
      ) : (
        <ExternalLink look="inline" href={projectUrl ?? ''}>
          {isGitHub ? 'On GitHub' : 'Project page'}
        </ExternalLink>
      )}
    </span>
  )
}

export function GroupList({ label, children }: { label: string; children: ReactNode }) {
  return (
    <ul aria-label={label} className="border-x border-t border-default bg-surface">
      {children}
    </ul>
  )
}

/** The whole line opens the group. `inEvent` leaves out what the page of the event says already. */
export function GroupRow({ group, inEvent = false }: { group: Group; inEvent?: boolean }) {
  const badge = badgeOf(group)
  const title = inEvent ? group.label || 'Certificates' : group.title
  const text = groupLine(inEvent ? { ...group, label: '' } : group)
  return (
    <li className="relative flex flex-wrap items-start gap-3 border-b border-default p-[min(1rem,4vw)] transition-[background-color] duration-hover hover:bg-quiet-hover tablet:items-center tablet:gap-5">
      <DateTile at={`${group.date}T12:00:00Z`} />
      <div className="grid min-w-0 flex-[1_1_6rem] grid-cols-1 items-center gap-x-6 gap-y-2 wrap-anywhere desktop:grid-cols-[minmax(0,1fr)_8rem_9rem_7rem]">
        <div>
          <h3 className="type-label-lg">
            <Link
              href={groupPage(group)}
              className="outline-none after:absolute after:inset-0 focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-(--kec-border-focus)"
            >
              {title}
            </Link>
          </h3>
          <p className="type-body-sm text-muted">{text}</p>
        </div>
        <div className="empty:hidden desktop:empty:block">
          {!inEvent && <GroupLink event={group.event?.id ?? null} projectUrl={group.projectUrl} />}
        </div>
        <p className="type-body-sm text-muted tabular-nums">{progressOf(group)}</p>
        <div className="desktop:justify-self-end">
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </div>
      </div>
      <Icon name="chevron-right" className="mt-1 tablet:mt-0" />
    </li>
  )
}
