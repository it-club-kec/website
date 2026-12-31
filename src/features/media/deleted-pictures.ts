import 'server-only'
import type { Block } from '@/lib/blocks'
import { picturesById } from './queries'

/** Every image block whose picture is gone, by the name of its field. A text with one is not published. */
export async function deletedPictures(blocks: Block[]): Promise<Record<string, string>> {
  const images = blocks.flatMap((block, index) =>
    block.type === 'image' ? [{ index, id: block.mediaId }] : [],
  )
  const there = new Set((await picturesById(images.map(({ id }) => id))).map(({ id }) => id))
  return Object.fromEntries(
    images
      .filter(({ id }) => !there.has(id))
      .map(({ index }) => [
        `blocks.${index}.mediaId`,
        'This picture was deleted. Choose another one.',
      ]),
  )
}
