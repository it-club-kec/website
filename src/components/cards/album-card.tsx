import { Yak } from '@/components/art/yak'
import { cx } from '@/lib/cx'
import { formatDay } from '@/lib/time'
import { cardBase, CardLink, CardPicture, type Heading, HoverLine } from './card'
import type { AlbumSummary } from '@/features/gallery/album'

export function AlbumCard({
  album,
  heading: Title = 'h3',
  eager,
}: {
  album: AlbumSummary
  heading?: Heading
  eager?: boolean
}) {
  return (
    <article
      className={cx(
        cardBase,
        'group relative grid grid-cols-1 content-start gap-4 transition-[scale] duration-hover active:scale-99 active:duration-press motion-reduce:active:scale-100',
      )}
    >
      <div className="relative">
        {album.cover ? (
          <CardPicture picture={album.cover} eager={eager} className="aspect-4/3" />
        ) : (
          <div className="grid aspect-4/3 place-items-center bg-subtle">
            <Yak pose="flashlight" className="w-3/4" />
          </div>
        )}
        <HoverLine className="-bottom-1 h-1 duration-card" />
      </div>
      <div className="grid grid-cols-1 gap-1">
        <Title className="type-heading-sm">
          <CardLink href={`/gallery/${album.slug}`}>{album.title}</CardLink>
        </Title>
        <p className="type-body-sm text-muted">
          {formatDay(album.heldOn)}
          {album.photoCount > 0 &&
            `, ${album.photoCount} ${album.photoCount === 1 ? 'photo' : 'photos'}`}
        </p>
      </div>
    </article>
  )
}
