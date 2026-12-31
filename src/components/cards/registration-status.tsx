import { Badge, type BadgeTone } from '@/components/badge'
import { ProgressBar } from '@/components/progress-bar'
import type { RegistrationState } from '@/features/events/event'

export const registrationStates: Record<
  Exclude<RegistrationState, 'none'>,
  { label: string; tone: BadgeTone }
> = {
  'opens-later': { label: 'Not open yet', tone: 'info' },
  open: { label: 'Open', tone: 'success' },
  'closes-soon': { label: 'Closes soon', tone: 'warning' },
  full: { label: 'Full', tone: 'warning' },
  closed: { label: 'Closed', tone: 'neutral' },
  over: { label: 'Over', tone: 'neutral' },
}

/** The page writes the words and knows the time. This only shows them. */
export function RegistrationStatus({
  state,
  label,
  title,
  message,
  seats,
}: {
  state: keyof typeof registrationStates
  /** Instead of the usual badge, such as "3 hours left". */
  label?: string
  title: string
  message?: string
  seats?: { taken: number; limit: number }
}) {
  const { tone, label: usual } = registrationStates[state]
  return (
    <div className="grid min-w-0 grid-cols-1 content-start justify-items-start gap-2 bg-subtle p-4">
      <Badge tone={tone}>{label ?? usual}</Badge>
      <p className="type-label-lg">{title}</p>
      {message && <p className="type-body-md text-muted">{message}</p>}
      {seats && (
        <ProgressBar
          label="Seats taken"
          value={Math.min(seats.taken, seats.limit)}
          max={seats.limit}
          text={`${seats.taken} of ${seats.limit}`}
          className="w-full pt-2"
        />
      )}
    </div>
  )
}
