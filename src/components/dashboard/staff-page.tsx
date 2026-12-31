import type { ReactNode } from 'react'
import { enter } from '@/lib/auth/enter'
import { isAllowed, type Allowed, type Staff } from '@/lib/auth/staff'
import { Yak } from '../art/yak'
import { ButtonLink } from '../button'
import { DashboardMessage } from './message'

/**
 * Every page under /dashboard is made with this, so none can forget to ask who is there. A test checks it.
 * `allowed` is a list of roles, or `{ right: 'events' }`. Everybody else gets "Not part of your role", and the page itself never runs.
 */
export function staffPage<Props extends object>(
  allowed: Allowed,
  Page: (props: Props & { staff: Staff }) => ReactNode | Promise<ReactNode>,
) {
  return async function StaffPage(props: Props) {
    const staff = await enter()
    if (!isAllowed(staff, allowed)) return <NotYourRole />
    return <Page {...props} staff={staff} />
  }
}

function NotYourRole() {
  return (
    <DashboardMessage
      title="Not part of your role"
      text="Ask an admin if you need this page."
      art={<Yak pose="locked" />}
    >
      <ButtonLink href="/dashboard">Go to overview</ButtonLink>
    </DashboardMessage>
  )
}
