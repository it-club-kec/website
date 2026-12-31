import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { OrderEditor } from '@/features/people/order-editor'
import { staffTeam, staffYears } from '@/features/people/staff'

export const metadata: Metadata = { title: 'Order of the team' }
export const instant = false

export default staffPage<PageProps<'/dashboard/team/order/[year]'>>(
  { right: 'pages' },
  async ({ params }) => {
    const { year: slug } = await params
    const year = (await staffYears()).find((one) => one.slug === slug)
    if (!year) notFound()
    return <OrderEditor key={year.version} year={year} members={await staffTeam(year.id)} />
  },
)
