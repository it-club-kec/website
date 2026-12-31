import type { Block } from '@/lib/blocks'
import { oneLine, plainText, tidyLines, tidySpans } from './spans'

/** The form of a block that survives Markdown exactly. It looks the same on the page. */
export function tidyBlock(block: Block): Block | null {
  switch (block.type) {
    case 'text': {
      const text = tidySpans(block.text)
      return plainText(text).trim() ? { ...block, text } : null
    }
    case 'list': {
      const items = block.items.map(tidySpans).filter((item) => plainText(item).trim())
      return items.length > 0 ? { ...block, items } : null
    }
    case 'heading':
      return { ...block, text: oneLine(block.text) }
    case 'quote':
      return {
        ...block,
        text: tidyLines(block.text),
        name: oneLine(block.name),
        about: oneLine(block.about),
      }
    case 'code':
      return { ...block, title: oneLine(block.title), code: block.code.replace(/\r\n?/g, '\n') }
    case 'image':
      return { ...block, caption: oneLine(block.caption) }
    case 'note':
      return { ...block, title: oneLine(block.title), text: tidyLines(block.text) }
    case 'question':
      return { ...block, question: oneLine(block.question), answer: tidyLines(block.answer) }
  }
}
