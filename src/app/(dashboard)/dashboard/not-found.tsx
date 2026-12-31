import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { DashboardMessage } from '@/components/dashboard/message'

export default function NotFound() {
  return (
    <DashboardMessage
      title="Wrong turn"
      text="This page moved or was deleted."
      art={<Yak pose="flashlight" />}
    >
      <ButtonLink href="/dashboard">Go to overview</ButtonLink>
    </DashboardMessage>
  )
}
