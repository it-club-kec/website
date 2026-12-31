'use client'

import { ScheduleRow } from '@/components/schedule-row'
import { useNow } from '@/lib/use-now'

type Step = { startsAt: string; endsAt: string; title: string; details?: string; isBreak?: boolean }

/** One step of the plan. It is marked while it is on. */
export function PlanRow({ step, madeAt }: { step: Step; madeAt: number }) {
  const { endsAt, ...shown } = step
  const [from, until] = [Date.parse(step.startsAt), Date.parse(endsAt)]
  const now = useNow(madeAt, [from, until])
  return <ScheduleRow {...shown} isNow={now >= from && now < until} />
}
