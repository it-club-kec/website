import type { Metadata } from 'next'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { sectionsFor } from '@/components/dashboard/sections'
import { staffPage } from '@/components/dashboard/staff-page'
import { AdminOverview } from '@/features/staff/admin-overview'
import { MaintainerOverview } from '@/features/staff/maintainer-overview'
import { TourOffer } from '@/features/tour/tour-offer'
import { WriterOverview } from '@/features/staff/writer-overview'
import { hasOwnRights, isAdmin } from '@/lib/auth/rights'
import { anyStaff, type Staff } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Overview' }
export const instant = false

export default staffPage(anyStaff, ({ staff }) => {
  const { role, rights, userId } = staff
  const offer = <TourOffer person={userId} />
  if (isAdmin(role)) return <AdminOverview>{offer}</AdminOverview>
  const isWriter = role !== 'maintainer' && rights.includes('write')
  const isMaintainer = role === 'maintainer' && rights.includes('events')
  return (
    <>
      {isMaintainer && <MaintainerOverview>{offer}</MaintainerOverview>}
      {isWriter && <WriterOverview userId={userId}>{offer}</WriterOverview>}
      {!isMaintainer && !isWriter && (
        <>
          <PageHead title={`Hello, ${staff.name}`} />
          {offer}
        </>
      )}
      {(hasOwnRights(role, rights) || (!isMaintainer && !isWriter)) && <YourPart staff={staff} />}
    </>
  )
})

/** For ticks that differ from the role: what this person can open. */
function YourPart({ staff }: { staff: Staff }) {
  const links = sectionsFor(staff).filter(({ href }) => href !== '/dashboard')
  return (
    <Box title="Your part">
      <ul className="flex flex-wrap gap-2">
        {links.map(({ label, href }) => (
          <li key={href}>
            <ButtonLink href={href} prefetch={false} variant="secondary" size="md">
              {label}
            </ButtonLink>
          </li>
        ))}
      </ul>
    </Box>
  )
}
