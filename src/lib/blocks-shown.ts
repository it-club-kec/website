import 'server-only'
import { readBlocks, type Block } from './blocks'
import { must } from './db/must'
import { publicDb } from './db/public'
import { uploadedPicture } from './media'
import type { Picture } from './picture'

type ImageBlock = Extract<Block, { type: 'image' }>
export type ShownImage = ImageBlock & { picture: Picture }
export type ShownBlock = Exclude<Block, ImageBlock> | ShownImage

/**
 * Loads all pictures of a text in one query. One that no longer exists is left out, and so is an
 * album photo, because only its album knows whether people agreed.
 */
export async function showBlocks(stored: unknown): Promise<ShownBlock[]> {
  const blocks = readBlocks(stored)
  const ids = new Set(blocks.flatMap((block) => (block.type === 'image' ? [block.mediaId] : [])))
  const rows = ids.size
    ? must(
        await publicDb
          .from('media')
          .select('id, bucket, path, alt, width, height')
          .in('id', [...ids])
          .eq('bucket', 'site')
          .limit(ids.size),
      )
    : []
  const pictures = new Map(rows.map((row) => [row.id, uploadedPicture(row)]))

  return blocks.flatMap((block): ShownBlock[] => {
    if (block.type !== 'image') return [block]
    const picture = pictures.get(block.mediaId)
    return picture ? [{ ...block, picture }] : []
  })
}
