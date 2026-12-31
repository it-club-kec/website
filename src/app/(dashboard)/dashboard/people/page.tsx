import type { Metadata, Route } from 'next'
import { redirect } from 'next/navigation'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { PrivateSearch } from '@/components/dashboard/private-search'
import { staffPage } from '@/components/dashboard/staff-page'
import { Pagination } from '@/components/pagination'
import { AiToolsBox } from '@/features/ai/tools-box'
import { AccountList } from '@/features/staff/account-list'
import { findInAccounts } from '@/features/staff/find'
import { InviteButton, InviteForm } from '@/features/staff/invite-form'
import { atOnce, staffPeople } from '@/features/staff/people'
import { PeopleBoxes } from '@/features/staff/people-boxes'
import { peopleSteps } from '@/features/tour/steps/people'
import { adminOnly } from '@/lib/auth/staff'
import { aiIsOn } from '@/lib/db/ai'
import { amount } from '@/lib/time'

export const metadata: Metadata = { title: 'People and roles' }
export const instant = false

type Props = PageProps<'/dashboard/people'>

export default staffPage<Props>(adminOnly, async ({ staff, searchParams }) => {
  const { page: asked } = await searchParams
  const page = typeof asked === 'string' && /^[1-9]\d{0,3}$/.test(asked) ? Number(asked) : 1
  const [accounts, asking, unconfirmed, isOn] = await Promise.all([
    staffPeople('accounts', (page - 1) * atOnce),
    staffPeople('asking'),
    staffPeople('unconfirmed', 0, 1),
    aiIsOn(),
  ])
  const viewer = { userId: staff.userId, role: staff.role, rights: staff.rights }
  if (page > 1 && accounts.people.length === 0) redirect('/dashboard/people')
  return (
    <>
      <PageHead title="People and roles" text="Only admins see this page." tour={peopleSteps.list}>
        <InviteButton />
      </PageHead>
      <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[14fr_9fr]">
        <div className="grid grid-cols-1 gap-6">
          <PeopleBoxes
            asking={asking.people}
            moreAsking={asking.total - asking.people.length}
            accounts={
              <PrivateSearch label="Name, email or role" most={atOnce} find={findInAccounts}>
                <AccountList people={accounts.people} viewer={viewer} />
                <Pagination
                  label="Pages of accounts"
                  page={page}
                  pages={Math.ceil(accounts.total / atOnce)}
                  href={(to) => `/dashboard/people?page=${to}` as Route}
                />
              </PrivateSearch>
            }
            viewer={viewer}
          />
          {unconfirmed.total > 0 && (
            <p className="type-body-sm text-muted">
              {amount(unconfirmed.total, 'more person', 'more people')} asked for access but did not
              open the link in our email yet.
            </p>
          )}
        </div>
        <div className="grid grid-cols-1 gap-6">
          <Box title="Invite a person" data-tour="people-invite">
            <InviteForm viewer={viewer} />
          </Box>
          {isOn && <AiToolsBox all />}
        </div>
      </div>
    </>
  )
})
