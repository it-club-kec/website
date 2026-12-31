import type { Route } from 'next'
import { ButtonLink, IconLink } from '@/components/button'
import { ContentRow } from '@/components/dashboard/content-list'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { ListTools } from '@/components/dashboard/list-tools'
import { MonthGroups } from '@/components/dashboard/month-groups'
import { PageHead } from '@/components/dashboard/page-head'
import { writingSteps } from '@/features/tour/steps/writing'
import type { Staff } from '@/lib/auth/staff'
import { rightNow } from '@/lib/made-at'
import { listMonths } from '@/lib/db/months'
import { nothingIn, readWhen } from '@/lib/months'
import { searchWords } from '@/lib/search-words'
import { formatAgo, formatDay } from '@/lib/time'
import { kindWords, type PostState } from './draft'
import type { PostKind } from './post'
import { PostMenu } from './post-menu'
import { authorFor, staffPosts, type PostFilter } from './staff-queries'
import { stateLooks } from './state-badge'

const kinds = {
  guide: {
    title: 'Guides',
    text: 'Writers work here. A lead writer checks a guide before it goes on the site.',
    button: 'Write a guide',
    empty: ['No guides yet', 'Write the first one. A short one is fine.'],
  },
  article: {
    title: 'Blog',
    text: 'Drafts, reviews and published articles.',
    button: 'New article',
    empty: ['No articles yet', 'Start a draft. Nobody sees it until it is published.'],
  },
} as const

const filters: { show?: PostFilter; label: string }[] = [
  { label: 'All' },
  { show: 'published', label: 'Published' },
  { show: 'review', label: 'In review' },
  { show: 'changes', label: 'Needs changes' },
  { show: 'draft', label: 'Draft' },
  { show: 'trash', label: 'Trash' },
]

export async function StaffPostList({
  kind,
  staff,
  query: { show: wanted, before, q, when: month },
}: {
  kind: PostKind
  staff: Staff
  query: Record<string, string | string[] | undefined>
}) {
  const { title, text, button, empty } = kinds[kind]
  const { path, staffPath } = kindWords[kind]
  const show = filters.find((filter) => filter.show && filter.show === wanted)?.show
  const words = searchWords(q)
  const when = readWhen(month)
  const [{ rows, total, next }, now, months] = await Promise.all([
    staffPosts({
      staff,
      kind,
      show,
      words,
      when,
      before: typeof before === 'string' ? before : undefined,
    }),
    rightNow(),
    listMonths(kind, { inTrash: show === 'trash', owner: authorFor(staff) ?? undefined }),
  ])
  const mayPublish = staff.rights.includes('publish')
  const address = (more: Record<string, string>) =>
    `${staffPath}?${new URLSearchParams(more)}` as Route
  const write = (
    <ButtonLink href={`${staffPath}/new` as Route} size="md">
      {button}
    </ButtonLink>
  )
  return (
    <>
      <PageHead title={title} text={text} tour={writingSteps.list}>
        {write}
      </PageHead>
      <ListTools
        label={mayPublish ? 'Title, author, topic or year' : 'Title, topic or year'}
        words={words}
        found={total}
        filters={filters}
        filtersLabel={`Which ${title === 'Blog' ? 'articles' : 'guides'}`}
        show={show}
        months={months}
        when={when}
        data-tour="post-filters"
      >
        {rows.length === 0 &&
          (when ? (
            <EmptyBox {...nothingIn(when)} />
          ) : show ? (
            <EmptyBox
              title={show === 'trash' ? 'The trash is empty' : 'Nothing here'}
              text={
                show === 'trash'
                  ? 'What you delete stays here for 30 days.'
                  : 'Look under All, or start something new.'
              }
            />
          ) : (
            <EmptyBox title={empty[0]} text={empty[1]}>
              {write}
            </EmptyBox>
          ))}
        {rows.length > 0 && (
          <MonthGroups
            label={title}
            rows={rows}
            dayOf={(row) => row.listed_at}
            data-tour="post-list"
          >
            {(row) => {
              const { id, slug, title } = row
              const state = row.state as PostState
              const inTrash = row.deleted_at !== null
              const isLive =
                state === 'published' && !inTrash && Date.parse(row.published_at ?? '') <= now
              const mayEdit = mayPublish || state !== 'published'
              const href = `${staffPath}/${id}` as Route
              return (
                <ContentRow
                  key={id}
                  heading="h3"
                  title={title}
                  href={inTrash ? undefined : href}
                  text={`${path}/${slug}${mayPublish && row.author_name ? `, by ${row.author_name}` : ''}`}
                  badge={stateLooks[state]}
                  edited={
                    state === 'published' && !inTrash && !isLive
                      ? `From ${formatDay(row.published_at ?? '')}`
                      : formatAgo(row.updated_at, now)
                  }
                >
                  {!inTrash && (
                    <IconLink
                      href={href}
                      prefetch={false}
                      icon={mayEdit ? 'edit' : 'visibility'}
                      label={`${mayEdit ? 'Edit' : 'Read'} ${title}`}
                      variant="ghost"
                      size="sm"
                    />
                  )}
                  <PostMenu
                    kind={kind}
                    mayPublish={mayPublish}
                    post={{ id, slug, title, state, isLive, inTrash }}
                  />
                </ContentRow>
              )
            }}
          </MonthGroups>
        )}
        {next && (
          <ButtonLink
            href={address({
              ...(show && { show }),
              ...(when && { when }),
              ...(words && { q: words }),
              before: next,
            })}
            prefetch={false}
            variant="secondary"
            className="self-start"
          >
            Show older
          </ButtonLink>
        )}
      </ListTools>
    </>
  )
}
