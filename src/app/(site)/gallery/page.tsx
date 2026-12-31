import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { DiscordBand } from '@/components/cards/discord-band'
import { AlbumsView } from '@/features/gallery/albums-view'
import { publishedAlbums } from '@/features/gallery/queries'
import { siteSettings } from '@/features/site/queries'

export const metadata = pageMetadata(publicPages.gallery)

export default async function GalleryPage() {
  const [albums, { discordUrl }] = await Promise.all([publishedAlbums(), siteSettings()])
  return (
    <>
      <AlbumsView albums={albums} />
      <DiscordBand href={discordUrl} />
    </>
  )
}
