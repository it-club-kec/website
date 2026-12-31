import { Badge, type BadgeTone } from '@/components/badge'
import type { PostState } from './draft'

export const stateLooks: Record<PostState, { label: string; tone: BadgeTone }> = {
  draft: { label: 'Draft', tone: 'warning' },
  in_review: { label: 'In review', tone: 'info' },
  changes: { label: 'Needs changes', tone: 'warning' },
  published: { label: 'Published', tone: 'success' },
}

export function StateBadge({ state }: { state: PostState }) {
  const { label, tone } = stateLooks[state]
  return (
    <Badge tone={tone} className="self-center">
      {label}
    </Badge>
  )
}
