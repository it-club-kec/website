import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { eventLine } from '@/features/events/event-head'
import { eventOr404 } from '@/features/events/staff'
import { AlbumEditor } from '@/features/gallery/album-editor'
import { albumForStaff, noAlbum, toEdited } from '@/features/gallery/staff'

export const metadata: Metadata = { title: 'Photos of an event' }
export const instant = false

export default staffPage<PageProps<'/dashboard/events/[id]/photos'>>(
  { right: 'events' },
  async ({ params }) => {
    const event = await eventOr404(params)
    const { id, title, slug, startsAt } = event
    const album = await albumForStaff({ event: id })
    // One editor, with an album or without: a second one would end the upload that makes the album.
    return (
      <AlbumEditor
        key={id}
        album={album ? toEdited(album) : noAlbum({ title, slug, startsAt })}
        event={id}
        title={title}
        text={eventLine(event)}
      />
    )
  },
)
