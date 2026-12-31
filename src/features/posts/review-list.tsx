import type { Route } from 'next'
import { ButtonLink, IconLink } from '@/components/button'
import { ContentList, ContentRow } from '@/components/dashboard/content-list'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { ListTools } from '@/components/dashboard/list-tools'
import { PageHead } from '@/components/dashboard/page-head'
import { writingSteps } from '@/features/tour/steps/writing'
import { rightNow } from '@/lib/made-at'
import { searchWords } from '@/lib/search-words'
import { amount, formatAgo, formatDay } from '@/lib/time'
import { kindWords } from './draft'
import { PostMenu } from './post-menu'
import { isOpen, reviewLooks, reviewState } from './review'
import { postsToReview, reviewCounts, type ReviewFilter } from './review-queries'

const path = '/dashboard/review'
const filters: { show: ReviewFilter; label: string; empty: [string, string] }[] = [
  {
    show: 'waiting',
    label: 'Waiting',
    empty: ['Nothing is waiting', 'A new article or guide appears here when its writer sends it.'],
  },
  {
    show: 'writer',
    label: 'With the writer',
    empty: ['No writer has notes to work on', 'What you send back stays here until it returns.'],
  },
  {
    show: 'published',
    label: 'Published',
    empty: ['Nothing is published yet', 'Look under Waiting.'],
  },
  {
    show: 'all',
    label: 'All',
    empty: ['Nothing here yet', 'Drafts appear when a writer sends them.'],
  },
]

/** 'Sent yesterday', 'Sent again 3 hours ago' */
export function sentWords(sentAt: string | null, isSecond: boolean, now: number) {
  const ago = formatAgo(sentAt ?? new Date(now).toISOString(), now)
  return `Sent ${isSecond ? 'again ' : ''}${ago.charAt(0).toLowerCase()}${ago.slice(1)}`
}

export const byline = (name: string, isCommunity: boolean) =>
  `${name || 'Somebody'}, ${isCommunity ? 'community' : 'club'} writer`

type Row = Awaited<ReturnType<typeof postsToReview>>['rows'][number]

function when({ state, sent_at, updated_at, published_at, isSecond, notes }: Row, now: number) {
  if (state === 'in_review') return sentWords(sent_at, isSecond, now)
  if (state === 'published') {
    const day = published_at ?? updated_at
    return Date.parse(day) > now ? `From ${formatDay(day)}` : formatAgo(day, now)
  }
  const open = notes.filter(isOpen).length
  return notes.length === 0
    ? 'No notes, only a few words'
    : `${amount(notes.length, 'note')}, ${notes.length - open} done`
}

export async function ReviewList({
  query: { show: wanted, page: asked, q },
}: {
  query: Record<string, string | string[] | undefined>
}) {
  const { show, empty } = filters.find((filter) => filter.show === wanted) ?? filters[0]!
  const page = typeof asked === 'string' && /^\d{1,4}$/.test(asked) ? Number(asked) : 0
  const words = searchWords(q)
  const [{ rows, total, more }, counts, now] = await Promise.all([
    postsToReview(show, page, words),
    reviewCounts(),
    rightNow(),
  ])
  const count = { waiting: counts.waiting, writer: counts.writer, published: 0, all: 0 }
  return (
    <>
      <PageHead
        title="To review"
        text="Read it, leave notes, then publish it or send it back."
        tour={writingSteps.reviewList}
      />
      <ListTools
        label="Title, author, topic or year"
        words={words}
        found={total}
        filters={filters.map(({ show, label }) => ({
          show: show === 'waiting' ? undefined : show,
          label: count[show] > 0 ? `${label} ${count[show]}` : label,
        }))}
        filtersLabel="Which articles"
        show={show === 'waiting' ? undefined : show}
        data-tour="post-filters"
      >
        {rows.length === 0 && <EmptyBox title={empty[0]} text={empty[1]} />}
        {rows.length > 0 && (
          <ContentList label="To review" data-tour="post-list">
            {rows.map((row) => {
              const { id, kind, slug, title, state } = row
              const isLive = state === 'published' && Date.parse(row.published_at ?? '') <= now
              return (
                <ContentRow
                  key={id}
                  title={title}
                  href={`${path}/${id}` as Route}
                  text={byline(row.author_name, row.isCommunity)}
                  badge={reviewLooks[reviewState(state, row.isSecond)]}
                  edited={when(row, now)}
                >
                  <IconLink
                    href={`${kindWords[kind].staffPath}/${id}` as Route}
                    prefetch={false}
                    icon="edit"
                    label={`Edit ${title}`}
                    variant="ghost"
                    size="sm"
                  />
                  <PostMenu kind={kind} mayPublish post={{ id, slug, title, state, isLive }} />
                </ContentRow>
              )
            })}
          </ContentList>
        )}
        {more && (
          <ButtonLink
            href={
              `${path}?${new URLSearchParams({ show, ...(words && { q: words }), page: String(page + 1) })}` as Route
            }
            prefetch={false}
            variant="secondary"
            className="self-start"
          >
            Show more
          </ButtonLink>
        )}
      </ListTools>
    </>
  )
}
