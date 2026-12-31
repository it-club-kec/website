import type { Metadata, Route } from 'next'
import { Alert } from '@/components/alert'
import { ButtonLink, IconLink } from '@/components/button'
import { ContentList, ContentRow } from '@/components/dashboard/content-list'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { FocusKeeper } from '@/components/dashboard/focus-keeper'
import { ListTools } from '@/components/dashboard/list-tools'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { TextLink } from '@/components/link'
import { stateLooks } from '@/features/posts/state-badge'
import { PageMenu } from '@/features/site/page-menu'
import { privacyPage, staffPages, type PageFilter } from '@/features/site/page-staff'
import { rightNow } from '@/lib/made-at'
import { searchWords } from '@/lib/search-words'
import { formatAgo } from '@/lib/time'

export const metadata: Metadata = { title: 'Pages and links' }
export const instant = false

const filters: { show?: PageFilter; label: string }[] = [
  { label: 'All' },
  { show: 'published', label: 'Published' },
  { show: 'draft', label: 'Draft' },
  { show: 'trash', label: 'Trash' },
]

export default staffPage<PageProps<'/dashboard/pages'>>(
  { right: 'pages' },
  async ({ searchParams }) => {
    const query = await searchParams
    const show = filters.find((filter) => filter.show && filter.show === query.show)?.show
    const words = searchWords(query.q)
    const [pages, privacy, now] = await Promise.all([
      staffPages(show, words),
      privacyPage(),
      rightNow(),
    ])
    const write = (
      <ButtonLink href="/dashboard/pages/new" size="md">
        New page
      </ButtonLink>
    )
    return (
      <>
        <PageHead
          title="Pages and links"
          text="Pages that the club writes itself, and their links."
        >
          <ButtonLink href="/dashboard/pages/links" variant="secondary" size="md">
            Links and switches
          </ButtonLink>
          <ButtonLink href="/dashboard/pages/addresses" variant="secondary" size="md">
            Old addresses
          </ButtonLink>
          {write}
        </PageHead>
        {(!privacy || privacy.deleted_at || privacy.state !== 'published') && (
          <Alert title="/privacy shows our standard text">
            It says what the website really does. You can start from it and publish your own words.{' '}
            <TextLink
              look="inline"
              href={
                (!privacy
                  ? '/dashboard/pages/new?for=privacy'
                  : privacy.deleted_at
                    ? '/dashboard/pages?show=trash'
                    : `/dashboard/pages/${privacy.id}`) as Route
              }
            >
              {!privacy
                ? 'Change the text'
                : privacy.deleted_at
                  ? 'Look in the trash'
                  : 'Open the draft'}
            </TextLink>
          </Alert>
        )}
        <ListTools
          label="Title or address"
          words={words}
          found={pages.length}
          filters={filters}
          filtersLabel="Which pages"
          show={show}
        >
          <FocusKeeper label="Pages" className="grid grid-cols-1">
            {pages.length > 0 ? (
              <ContentList label="Pages">
                {pages.map((page) => {
                  const { id, slug, title, state, inMenu, inTrash, updatedAt } = page
                  const href = `/dashboard/pages/${id}` as Route
                  return (
                    <ContentRow
                      key={id}
                      title={title}
                      href={inTrash ? undefined : href}
                      text={`/${slug}${inMenu ? ', in the footer' : ''}`}
                      badge={stateLooks[state]}
                      edited={formatAgo(updatedAt, now)}
                    >
                      {!inTrash && (
                        <IconLink
                          href={href}
                          prefetch={false}
                          icon="edit"
                          label={`Edit ${title}`}
                          variant="ghost"
                          size="sm"
                        />
                      )}
                      <PageMenu page={page} />
                    </ContentRow>
                  )
                })}
              </ContentList>
            ) : show ? (
              <EmptyBox
                title={show === 'trash' ? 'The trash is empty' : 'Nothing here'}
                text={
                  show === 'trash'
                    ? 'What you delete stays here for 30 days.'
                    : 'Look under All, or write a new one.'
                }
              />
            ) : (
              <EmptyBox
                title="No pages yet"
                text="Write one for the rules of the club, for example."
              >
                {write}
              </EmptyBox>
            )}
          </FocusKeeper>
        </ListTools>
      </>
    )
  },
)
