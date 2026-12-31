import type { Route } from 'next'
import type { ReactNode } from 'react'
import type { RichText } from '@/lib/blocks'
import type { ShownBlock, ShownImage } from '@/lib/blocks-shown'
import { cx } from '@/lib/cx'
import { linkShape } from '@/lib/link-shape'
import { Accordion } from './accordion'
import { Alert } from './alert'
import { CodeBlock } from './code-block'
import { ExplainedWord } from './explained-spot'
import { ExternalLink, TextLink } from './link'
import { Quote } from './quote'

const looks = {
  article: '[&>*+*]:mt-6 [&>details+details]:mt-0',
  steps: '[&>*+*]:mt-4 [&>*+h2]:mt-12 [&>details+details]:mt-0',
}

/** The headings with their addresses, in order, for a list of contents. */
export function headingsOf(blocks: ShownBlock[]) {
  const used = new Set<string>()
  return blocks.flatMap((block) => {
    if (block.type !== 'heading') return []
    // Without "section-", a heading called "Content" would take the id of the page itself.
    const words = `section-${
      block.text
        .toLowerCase()
        .match(/[\p{L}\p{M}\p{N}]+/gu)
        ?.join('-') ?? ''
    }`
    let id = words
    for (let copy = 2; used.has(id); copy++) id = `${words}-${copy}`
    used.add(id)
    return [{ id, text: block.text }]
  })
}

/** Everything staff write in the editor. It brings no width, so put it in a column. `steps` counts the headings. */
export function Blocks({
  blocks,
  steps = false,
  under,
}: {
  blocks: ShownBlock[]
  steps?: boolean
  /** What stands below a block, such as the notes of a review. */
  under?: (block: ShownBlock) => ReactNode
}) {
  const headings = headingsOf(blocks)
  let step = 0
  return (
    <div className={cx('wrap-anywhere whitespace-pre-line', steps ? looks.steps : looks.article)}>
      {blocks.map((block, index) => {
        // By its number, so what is typed under a block stays when another one comes in above it.
        const key = block.id ? `block-${block.id}` : index
        let shown: ReactNode
        if (block.type === 'heading') {
          const { id, text } = headings[step++]!
          shown = (
            <h2 key={key} id={id} className="scroll-mt-6 type-heading-lg">
              {steps ? `${step}. ${text}` : text}
            </h2>
          )
        } else shown = <Block key={key} block={block} />
        return under ? (
          <div key={key} className="group/block relative">
            {shown}
            {under(block)}
          </div>
        ) : (
          shown
        )
      })}
    </div>
  )
}

function Block({ block }: { block: Exclude<ShownBlock, { type: 'heading' }> }) {
  switch (block.type) {
    case 'text':
      return (
        <p className="type-body-lg">
          <Words text={block.text} />
        </p>
      )
    case 'list': {
      const List = block.ordered ? 'ol' : 'ul'
      return (
        <List
          className={`grid gap-2 pl-7 type-body-lg ${block.ordered ? 'list-decimal' : 'list-disc'}`}
        >
          {block.items.map((item, index) => (
            <li key={index} className="pl-1 marker:text-muted">
              <Words text={item} />
            </li>
          ))}
        </List>
      )
    }
    case 'quote':
      return <Quote {...block} />
    case 'code':
      return <CodeBlock title={block.title || undefined} code={block.code} />
    case 'image':
      return <Photo {...block} />
    case 'note':
      return (
        <Alert tone={block.tone} title={block.title}>
          {block.text}
        </Alert>
      )
    case 'question':
      return <Accordion question={block.question}>{block.answer}</Accordion>
  }
}

/** A page can add an explanation to a word, see features/posts/glossary.ts. */
export function Words({ text }: { text: (RichText[number] & { explain?: string })[] }) {
  return text.map(({ text: plain, bold, italic, code, link, explain }, index) => {
    let words: ReactNode = plain
    if (code)
      words = (
        <code className="bg-subtle px-1 font-code text-[0.875em] [font-variant-ligatures:none]">
          {words}
        </code>
      )
    if (italic) words = <em>{words}</em>
    if (bold) words = <strong className="font-semibold">{words}</strong>
    if (explain)
      return (
        <ExplainedWord key={index} meaning={explain}>
          {words}
        </ExplainedWord>
      )
    return (
      <WordLink key={index} href={link}>
        {words}
      </WordLink>
    )
  })
}

function WordLink({ href, children }: { href?: string; children: ReactNode }) {
  if (!href || !linkShape.test(href)) return children
  return href.startsWith('/') ? (
    <TextLink look="inline" href={href as Route}>
      {children}
    </TextLink>
  ) : (
    <ExternalLink look="inline" href={href}>
      {children}
    </ExternalLink>
  )
}

const tallest = 720

function Photo({ picture, caption }: ShownImage) {
  const { src, small, width, height, alt } = picture
  return (
    <figure className="grid grid-cols-1 gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        srcSet={small && `${small} ${Math.min(640, width)}w, ${src} ${width}w`}
        sizes="(min-width: 75rem) 57.5rem, 100vw"
        width={width}
        height={height}
        alt={alt}
        loading="lazy"
        decoding="async"
        style={{ maxWidth: (tallest * width) / height }}
        className="h-auto w-full bg-subtle"
      />
      {caption && <figcaption className="type-body-sm text-muted">{caption}</figcaption>}
    </figure>
  )
}
