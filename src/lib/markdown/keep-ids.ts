import type { Block } from '@/lib/blocks'

const bare = (block: Block) => JSON.stringify({ ...block, id: undefined })
const wordsOf = (block: Block) =>
  new Set(
    bare(block)
      .toLowerCase()
      .match(/[\p{L}\p{M}\p{N}]{2,}/gu),
  )

function likeness(one: Set<string>, two: Set<string>) {
  let both = 0
  for (const word of one) if (two.has(word)) both++
  return (2 * both) / (one.size + two.size || 1)
}

/**
 * Markdown has no numbers for blocks, but the notes of a review hang on them. So a block that is
 * the same as before, or nearly, gets its number back. No number is used twice.
 */
export function keepIds(before: Block[], after: Block[]): Block[] {
  const left = new Map<string, Block[]>()
  for (const block of before) {
    if (block.id) left.set(bare(block), [...(left.get(bare(block)) ?? []), block])
  }
  const ids = after.map((block) => left.get(bare(block))?.shift()?.id)
  const used = new Set(ids)
  const others = before
    .filter(({ id }) => id && !used.has(id))
    .map((block) => ({ block, words: wordsOf(block) }))
  after.forEach((block, index) => {
    if (ids[index]) return
    const words = wordsOf(block)
    let best = { score: 0.5, id: undefined as number | undefined }
    for (const other of others) {
      if (other.block.type !== block.type || used.has(other.block.id)) continue
      const score = likeness(words, other.words)
      if (score > best.score) best = { score, id: other.block.id }
    }
    ids[index] = best.id
    if (best.id) used.add(best.id)
  })
  return after.map((block, index) => {
    const { id, ...rest } = { ...block, id: ids[index] }
    return (id ? { id, ...rest } : rest) as Block
  })
}
