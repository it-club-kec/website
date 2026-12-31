import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { AlbumEditor } from '@/features/gallery/album-editor'
import { albumForStaff, toEdited } from '@/features/gallery/staff'
import { formatDay } from '@/lib/time'

export const metadata: Metadata = { title: 'Album' }
export const instant = false

export default staffPage<PageProps<'/dashboard/albums/[id]'>>(
  { right: 'events' },
  async ({ params }) => {
    const { id } = await params
    const album = /^\d{1,15}$/.test(id) ? await albumForStaff({ id: Number(id) }) : null
    if (!album) notFound()
    const { title, heldOn } = album.words
    return (
      <AlbumEditor
        key={album.id}
        album={toEdited(album)}
        title={title}
        text={`Album, ${formatDay(heldOn)}`}
      />
    )
  },
)
