import { CardArrow, CardLink, HoverLine } from '@/components/cards/card'
import { formatDay } from '@/lib/time'
import type { SearchResult } from './queries'

const kinds: Record<SearchResult['kind'], { name: string; folder: string }> = {
  event: { name: 'Event', folder: '/events' },
  guide: { name: 'Guide', folder: '/guides' },
  article: { name: 'Article', folder: '/blog' },
  person: { name: 'Team', folder: '/team' },
  page: { name: 'Page', folder: '' },
}

export function ResultRow({ result }: { result: SearchResult }) {
  const { name, folder } = kinds[result.kind]
  const details = result.startsAt
    ? [formatDay(result.startsAt), result.place].filter(Boolean).join(', ')
    : result.summary
  return (
    <article className="group relative flex items-center gap-6 border-b border-default py-4 pr-1 transition-[background-color] duration-hover active:bg-quiet-hover active:duration-press">
      <div className="grid min-w-0 grow gap-1">
        <p className="type-label-md text-muted">{name}</p>
        <h2 className="type-heading-sm">
          <CardLink href={`${folder}/${result.slug}`} prefetch={false}>
            {result.title}
          </CardLink>
        </h2>
        {details && <p className="type-body-md text-muted">{details}</p>}
      </div>
      <CardArrow large />
      <HoverLine className="-bottom-px h-0.5 duration-line" />
    </article>
  )
}
