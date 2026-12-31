import type { Block } from '@/lib/blocks'

/**
 * What the field of the text holds: the blocks, or Markdown that is not blocks yet, together with the
 * last blocks. No server takes the second one, but a device can keep it, and it counts as a change.
 */
export type Typed = {
  blocks: Block[]
  markdown?: string
  /** Why it cannot become blocks. Empty while somebody is still typing. */
  why?: string
}

export const writeText = (typed: Required<Typed>) => JSON.stringify(typed)

export function readText(json: string): Typed {
  const found = JSON.parse(json) as Block[] | Typed
  return Array.isArray(found) ? { blocks: found } : found
}
