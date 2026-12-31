import type { ReactNode } from 'react'
import { Yak } from '@/components/art/yak'
import { Badge, type BadgeTone } from '@/components/badge'
import { Box } from '@/components/dashboard/box'
import { Numbers } from '@/components/dashboard/numbers'
import { PageHead } from '@/components/dashboard/page-head'
import { rightNow } from '@/lib/made-at'
import { formatAgo, nepalDay } from '@/lib/time'
import { ownPosts } from './overview'

const states: Record<string, [string, BadgeTone]> = {
  draft: ['Draft', 'warning'],
  in_review: ['In review', 'info'],
  changes: ['Needs changes', 'warning'],
  published: ['Published', 'success'],
}

/** `children` stand under the title. */
export async function WriterOverview({
  userId,
  children,
}: {
  userId: string
  children: ReactNode
}) {
  const now = await rightNow()
  const posts = await ownPosts(userId)
  const inState = (wanted: string) => posts.filter(({ state }) => state === wanted)
  const published = inState('published')
  const month = nepalDay(now).slice(0, 7)
  const thisMonth = published.filter(
    ({ published_at }) => published_at && nepalDay(Date.parse(published_at)).startsWith(month),
  )
  return (
    <>
      <PageHead title="Hello, writer" text="Your guides and articles, and where they stand." />
      {children}
      <Numbers
        figures={[
          {
            label: 'Drafts',
            value: inState('draft').length,
            text: `${inState('in_review').length} waiting for a check`,
          },
          { label: 'Published', value: published.length, text: `${thisMonth.length} this month` },
        ]}
      />
      <div className="grid grid-cols-1 gap-6 desktop:grid-cols-[18fr_7fr]">
        <Box title="Your work">
          {posts.length ? (
            <ul>
              {posts.slice(0, 5).map(({ id, kind, slug, title, state, updated_at }) => {
                const [name, tone] = states[state]!
                return (
                  <li
                    key={id}
                    className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 border-b border-default py-4 last:border-b-0 tablet:grid-cols-[1fr_7.5rem_9rem] tablet:px-6"
                  >
                    <div className="min-w-0 wrap-anywhere">
                      <p className="type-label-lg">{title}</p>
                      <p className="type-body-sm text-muted">
                        {kind === 'guide' ? '/guides/' : '/blog/'}
                        {slug}
                      </p>
                    </div>
                    <Badge tone={tone} className="justify-self-start">
                      {name}
                    </Badge>
                    <p className="type-body-sm text-muted">{formatAgo(updated_at, now)}</p>
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="type-body-md text-muted">You have not written anything yet.</p>
          )}
        </Box>
        <Box title="Stuck?">
          <Yak pose="thinking" className="w-35.5" />
          <p className="type-body-lg">Start with the question a new student would ask.</p>
        </Box>
      </div>
    </>
  )
}
