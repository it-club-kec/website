import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import type { EmailState } from './queries'

const words: Record<EmailState, [string, IconName]> = {
  waiting: ['Email is on its way', 'schedule'],
  sent: ['Email sent', 'check-circle'],
  bounced: ['Email came back, the address does not exist', 'error'],
  unknown: ['Email may not have arrived', 'error'],
  failed: ['Email was not sent', 'error'],
}

/** Whether an answer reached the email service. After 90 days nobody knows it any more. */
export function EmailNote({ state }: { state: EmailState | undefined }) {
  if (!state) return null
  const [text, icon] = words[state]
  return (
    <p className="flex items-center gap-2 type-body-sm text-muted">
      <Icon name={icon} size="sm" />
      {text}
    </p>
  )
}
