import { JsonLd, trailData } from '@/app/json-ld'
import { pageMetadata } from '@/app/metadata'
import { ButtonLink } from '@/components/button'
import { DiscordBand } from '@/components/cards/discord-band'
import { EmptySection } from '@/components/cards/empty-section'
import { pages } from '@/components/layout/nav'
import { PageTop } from '@/components/layout/page-top'
import type { Album } from '@/features/gallery/album'
import { Photos } from '@/features/gallery/photos'
import { albumBySlug, publishedAlbums } from '@/features/gallery/queries'
import { MovedOrNotFound } from '@/features/site/moved'
import { siteSettings } from '@/features/site/queries'
import { formatDay } from '@/lib/time'

type Props = PageProps<'/gallery/[slug]'>

export const ensureStatic = 'navigation'
export const instant = false

export async function generateStaticParams() {
  const albums = await publishedAlbums()
  return albums.length ? albums.map(({ slug }) => ({ slug })) : [{ slug: 'none' }]
}

const introOf = ({ heldOn, summary }: Album) =>
  [`${formatDay(heldOn)}.`, summary].filter(Boolean).join(' ')

export async function generateMetadata({ params }: Props) {
  const { slug } = await params
  const album = await albumBySlug(slug)
  if (!album) return { title: 'Page not found', robots: { index: false } }
  return pageMetadata({
    title: `Photos: ${album.title}`,
    description: `Photos of KEC IT Club. ${introOf(album)}`,
    path: `/gallery/${slug}`,
  })
}

export default async function AlbumPage({ params }: Props) {
  const { slug } = await params
  const album = await albumBySlug(slug)
  if (!album) return <MovedOrNotFound path={`/gallery/${slug}`} />
  const { discordUrl } = await siteSettings()
  return (
    <>
      <JsonLd data={[trailData('gallery', { slug, title: album.title })]} />
      <PageTop title={album.title} intro={introOf(album)} />
      <div className="page-width grid grid-cols-1 justify-items-start gap-7 pb-(--kec-layout-section) tablet:gap-10">
        {album.photos.length > 0 ? (
          <Photos title={album.title} photos={album.photos} />
        ) : (
          <EmptySection
            kind="gallery"
            message="When someone adds photos of this day, they show up here."
          />
        )}
        <ButtonLink href={pages.gallery.href} variant="secondary">
          All albums
        </ButtonLink>
      </div>
      <DiscordBand href={discordUrl} />
    </>
  )
}
