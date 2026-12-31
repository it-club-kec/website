import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { z } from 'zod'
import { ButtonLink } from '@/components/button'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { staffPerson } from '@/features/staff/people'
import { PersonRights } from '@/features/staff/person-rights'
import { peopleSteps } from '@/features/tour/steps/people'
import { isAdmin } from '@/lib/auth/rights'
import { adminOnly } from '@/lib/auth/staff'
import { rightNow } from '@/lib/made-at'
import { formatAgo, formatDay } from '@/lib/time'

export const metadata: Metadata = { title: 'Role and rights' }
export const instant = false

type Props = PageProps<'/dashboard/people/[id]'>

export default staffPage<Props>(adminOnly, async ({ staff, params }) => {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [person, now] = await Promise.all([staffPerson(id), rightNow()])
  if (!person || person.status === 'pending') notFound()
  const isAbove = staff.role !== 'super_admin' && isAdmin(person.role)
  if (id === staff.userId || isAbove) redirect('/dashboard/people')
  const { name, email, since, lastLogin } = person
  return (
    <>
      <PageHead
        title={name}
        text={`${email}, here since ${formatDay(since)}`}
        tour={peopleSteps.rights}
      >
        <ButtonLink href="/dashboard/people" variant="secondary" size="md">
          All people
        </ButtonLink>
      </PageHead>
      <PersonRights
        viewer={{ userId: staff.userId, role: staff.role, rights: staff.rights }}
        person={person}
        seen={lastLogin ? `Last login: ${formatAgo(lastLogin, now)}.` : 'Never logged in.'}
      />
    </>
  )
})
