'use client'

import { Yak } from '@/components/art/yak'
import { Button } from '@/components/button'
import { DashboardMessage } from '@/components/dashboard/message'

export default function DashboardError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <DashboardMessage
      live="urgent"
      title="This did not load"
      text="Nothing is lost. Please try again."
      art={<Yak pose="break" />}
    >
      <Button onClick={() => retry()}>Try again</Button>
    </DashboardMessage>
  )
}
