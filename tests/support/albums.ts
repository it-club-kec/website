import { removeFiles } from './media'
import { sql } from './sql'

/** With every photo in them, and both files of each. */
export async function removeAlbums(like: string) {
  const inside = `select media_id from public.photos p join public.albums a on a.id = p.album_id where a.slug like '%${like}%'`
  const photos = sql(`select id, bucket, path from public.media where id in (${inside})`)
  sql(`delete from public.albums where slug like '%${like}%'`)
  for (const line of photos.split('\n').filter(Boolean)) {
    const [id = '', bucket = '', path = ''] = line.split('|')
    await removeFiles(id, { bucket, path })
  }
}
