import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Alert } from '@/components/alert'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { MailboxRest } from '@/components/mailbox-rest'
import { FilterChipLink } from '@/components/filter-chip'
import { Table } from '@/components/table'
import {
  allFiles,
  byHand,
  groupPart,
  listOf,
  oneCertificate,
  oneGroup,
  type Show,
} from '@/features/certificates/addresses'
import { DownloadButton } from '@/features/certificates/files-dialog'
import { FixList } from '@/features/certificates/fix-list'
import {
  hasArrived,
  isProblem,
  isWaiting,
  kinds,
  type Person,
  statusWords,
} from '@/features/certificates/group'
import { SendAll, StopAll } from '@/features/certificates/group-buttons'
import { GroupLink } from '@/features/certificates/group-row'
import { dayWords, daysUntilSent } from '@/features/certificates/mail-day'
import {
  approvals,
  mailboxRest,
  groupOr404,
  mailDay,
  peopleOfGroup,
} from '@/features/certificates/queries'
import { sendRestFromMailbox } from '@/features/certificates/send-actions'
import { WaitFor } from '@/features/certificates/wait-for'
import { dailyEmails } from '@/lib/email/send'
import { amount, formatDay } from '@/lib/time'
import { adminOnly, isAllowed } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Certificates of one group' }
export const instant = false

const shows: Record<Show, { label: string; has: (person: Person) => boolean }> = {
  all: { label: 'All', has: () => true },
  arrived: { label: 'Sent', has: ({ status }) => hasArrived(status) },
  waiting: { label: 'Waiting', has: ({ status }) => isWaiting(status) },
  problems: { label: 'Problems', has: ({ status }) => isProblem(status) },
}

export default staffPage<PageProps<'/dashboard/certificates/[id]'>>(
  { right: 'certificates' },
  async ({ params, searchParams, staff }) => {
    const [group, asked] = await Promise.all([groupOr404(params), searchParams])
    const { id, state, title } = group
    if (state === 'draft') redirect(groupPart(id, 'people'))
    const [people, day, [last]] = await Promise.all([peopleOfGroup(id), mailDay(), approvals(id)])
    // A finished file holds signatures, so only an admin takes one.
    const isAdmin = isAllowed(staff, adminOnly)
    const rest = isAdmin ? await mailboxRest(id) : null
    const kept = people.filter(({ status }) => status !== 'cancelled')
    const count = (has: (person: Person) => boolean) => kept.filter(has).length
    const drafts = count(({ status }) => status === 'draft')
    const notSent = count(({ status }) => status === 'not_sent')
    const waiting = count(shows.waiting.has)
    const sent = count(shows.arrived.has)
    const problems = kept.filter(shows.problems.has)
    const isMaking = drafts > 0 && Boolean(last && Date.parse(last.until) > Date.now())
    const show = Object.hasOwn(shows, String(asked.show)) ? (asked.show as Show) : 'all'
    const listed = (show === 'all' ? people : kept).filter(shows[show].has)
    const lastDay = dayWords(daysUntilSent(day, dailyEmails), Date.now())
    return (
      <>
        <PageHead
          title={title}
          text={[
            group.label || (group.kind === 'event' ? '' : kinds[group.kind]),
            amount(kept.length, 'person', 'people'),
            formatDay(`${group.date}T12:00:00Z`),
          ]
            .filter(Boolean)
            .join(', ')}
        >
          <ButtonLink href={listOf()} size="md" variant="secondary">
            All certificates
          </ButtonLink>
          {isAdmin && drafts === 0 && kept.length > 0 && (
            <DownloadButton
              group={id}
              href={allFiles(id)}
              label="Download all"
              title={`Download ${amount(kept.length, 'certificate')}?`}
              text="You get one ZIP with every PDF and a list of the names, emails, IDs and private links."
            />
          )}
        </PageHead>
        <GroupLink event={group.eventId} projectUrl={group.projectUrl} words="Go to the event" />
        {isMaking && (
          <Alert title={`${kept.length - drafts} of ${kept.length} certificates are ready`}>
            <WaitFor />
            We make them now. You can close this page.
          </Alert>
        )}
        {drafts > 0 && !isMaking && (
          <Alert
            tone="warning"
            title={`${amount(drafts, 'certificate')} ${drafts === 1 ? 'is' : 'are'} not made`}
          >
            <p>
              The approval ended first. The finished ones stay. Approve the rest once more, then the
              emails go out.
            </p>
            <Link href={groupPart(id, 'check')} className="underline underline-offset-4">
              Check and approve the rest
            </Link>
          </Alert>
        )}
        {problems.length > 0 && (
          <>
            <Alert
              tone="warning"
              title={`${amount(problems.length, 'certificate')} did not arrive`}
            >
              {problems.length === 1 ? 'Its ID stays' : 'Their certificate IDs stay'} the same when
              you send again.
            </Alert>
            <FixList group={id} people={problems} isAdmin={isAdmin} />
          </>
        )}
        {waiting > 0 && (
          <>
            <Alert title={`${sent} sent, ${waiting} on the way`}>
              The last one goes out {lastDay}. At most {dailyEmails.bulk} certificates go out in one
              day. You do not need to do anything.
            </Alert>
            <Box title="Do not want to wait?">
              <p className="type-body-sm text-muted">
                {isAdmin
                  ? 'Send them from your own mailbox. The email, the name and the certificate are filled in for each person.'
                  : 'An admin can send them by hand from their own mailbox.'}
              </p>
              <div className="flex flex-wrap items-start gap-2">
                {rest && rest.waiting > 0 && (
                  <MailboxRest id={id} {...rest} send={sendRestFromMailbox} isShort />
                )}
                {isAdmin && (
                  <ButtonLink href={byHand(id)} size="md" variant="secondary">
                    One by one, by hand
                  </ButtonLink>
                )}
                <StopAll group={id} />
              </div>
            </Box>
          </>
        )}
        {drafts === 0 && notSent > 0 && (
          <Box
            title={notSent === 1 ? '1 certificate is ready' : `${notSent} certificates are ready`}
          >
            <p className="type-body-sm text-muted">
              Nobody got an email yet. The last one would go out{' '}
              {dayWords(daysUntilSent(day, dailyEmails, notSent), Date.now())}.
            </p>
            <div className="flex flex-wrap items-start gap-2">
              <SendAll group={id} people={notSent} />
              {isAdmin && (
                <ButtonLink href={byHand(id)} size="md" variant="secondary">
                  One by one, by hand
                </ButtonLink>
              )}
            </div>
          </Box>
        )}
        <nav aria-label="Which certificates">
          <ul className="flex flex-wrap gap-2">
            {(Object.keys(shows) as Show[]).map((key) => (
              <li key={key}>
                <FilterChipLink href={oneGroup(id, key)} selected={show === key} scroll={false}>
                  {shows[key].label} {key === 'all' ? kept.length : count(shows[key].has)}
                </FilterChipLink>
              </li>
            ))}
          </ul>
        </nav>
        {listed.length === 0 ? (
          <p className="text-muted">Nobody is here.</p>
        ) : (
          <Table
            caption="Certificates in this group"
            columns={[
              {
                label: 'Certificate ID',
                nowrap: true,
                cell: ({ id: one, number }) => (
                  <Link href={oneCertificate(id, one)} className="underline underline-offset-4">
                    {number}
                  </Link>
                ),
              },
              { label: 'Name', cell: ({ name }) => name, strong: true },
              { label: 'Status', cell: ({ status }) => statusWords[status] },
              { label: 'Email', cell: ({ email }) => email ?? 'No email', wide: true },
            ]}
            rows={listed}
            rowKey={({ id }) => id}
          />
        )}
      </>
    )
  },
)
