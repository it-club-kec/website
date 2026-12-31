import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { oneGroup } from '@/features/certificates/addresses'
import { mailLinks } from '@/features/certificates/by-hand'
import { ByHandList } from '@/features/certificates/by-hand-list'
import { OpenFiles } from '@/features/certificates/files-dialog'
import { isProblem, isWaiting } from '@/features/certificates/group'
import { groupOr404, peopleOfGroup } from '@/features/certificates/queries'
import { areFilesOpen } from '@/features/certificates/unlocked'
import { adminOnly } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Send certificates by hand' }
export const instant = false

export default staffPage<PageProps<'/dashboard/certificates/[id]/by-hand'>>(
  adminOnly,
  async ({ params, staff }) => {
    const group = await groupOr404(params)
    if (group.state === 'draft') redirect(oneGroup(group.id))
    const isOpen = await areFilesOpen(staff.userId, group.id)
    const people = isOpen
      ? (await peopleOfGroup(group.id)).filter(
          ({ status }) =>
            status === 'not_sent' ||
            status === 'no_email' ||
            isWaiting(status) ||
            isProblem(status),
        )
      : []
    return (
      <>
        <PageHead
          title="Send by hand"
          text={`${group.title}. Open the email, add the PDF, send it, then say that you sent it. Until then our own email still goes out.`}
        ></PageHead>
        {!isOpen ? (
          <Box title="Type your password" className="max-w-xl">
            <OpenFiles group={group.id} />
          </Box>
        ) : people.length === 0 ? (
          <EmptyBox title="Everybody has theirs" text="Nobody is left to send to." />
        ) : (
          <ByHandList
            group={group.id}
            people={people.map(({ id, version, number, name, email, status }) => ({
              id,
              version,
              number,
              name,
              email,
              status,
              ...mailLinks(group, { id: number, version, name, email }),
            }))}
          />
        )}
      </>
    )
  },
)
