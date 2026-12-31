'use client'

import { useState } from 'react'
import { AlbumCard } from '@/components/cards/album-card'
import { EmptySection } from '@/components/cards/empty-section'
import { pages } from '@/components/layout/nav'
import { PageTop } from '@/components/layout/page-top'
import { KindFilter, ofKind } from '@/features/events/kind-filter'
import type { AlbumSummary } from './album'

export function AlbumsView({ albums }: { albums: AlbumSummary[] }) {
  const [chosen, choose] = useState('All')
  const shown = ofKind(albums, chosen)
  return (
    <>
      <PageTop title="Gallery" intro="What we made, and the people who made it.">
        {albums.length > 0 && <KindFilter chosen={chosen} onChoose={choose} />}
        <p role="status" className="sr-only">
          {chosen !== 'All' && `${shown.length} ${shown.length === 1 ? 'album' : 'albums'}`}
        </p>
      </PageTop>
      <div className="page-width pb-(--kec-layout-section)">
        {shown.length > 0 ? (
          <ul className="grid grid-cols-1 gap-6 tablet:grid-cols-2 tablet:gap-y-10 desktop:grid-cols-3">
            {shown.map((album, index) => (
              <li key={album.slug} className="grid grid-cols-1">
                <AlbumCard album={album} heading="h2" eager={index < 3} />
              </li>
            ))}
          </ul>
        ) : (
          <EmptySection
            kind="gallery"
            href={pages.events.href}
            {...(albums.length > 0 && { title: 'No photos of this yet' })}
          />
        )}
      </div>
    </>
  )
}
