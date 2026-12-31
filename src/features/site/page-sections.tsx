import { Yak } from '@/components/art/yak'
import { Blocks, headingsOf, Words } from '@/components/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'

/** The words before the first heading, then each heading beside its own words, over the whole page. */
export function PageSections({ blocks, label }: { blocks: ShownBlock[]; label: string }) {
  const starts = blocks.flatMap(({ type }, index) => (type === 'heading' ? [index] : []))
  const first = blocks.slice(0, starts[0] ?? blocks.length)
  return (
    <article aria-label={label} className="grid grid-cols-1">
      {first.length > 0 && (
        <div className="pb-10 desktop:pb-14">
          <Opening blocks={first} />
        </div>
      )}
      {headingsOf(blocks).map(({ id, text }, index) => (
        <section
          key={id}
          aria-labelledby={id}
          className="grid grid-cols-1 gap-4 border-t border-default py-8 desktop:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] desktop:gap-10 desktop:py-12"
        >
          <h2 id={id} className="scroll-mt-6 type-heading-lg wrap-anywhere">
            {text}
          </h2>
          <Blocks blocks={blocks.slice(starts[index]! + 1, starts[index + 1])} />
        </section>
      ))}
    </article>
  )
}

type List = Extract<ShownBlock, { type: 'list' }>
const isSteps = (block: ShownBlock): block is List =>
  block.type === 'list' && Boolean(block.ordered) && block.items.length > 1

/** A numbered list becomes large cards over the whole page. The rest stays as it was written. */
function Opening({ blocks }: { blocks: ShownBlock[] }) {
  const at = blocks.findIndex(isSteps)
  const list = blocks[at]
  if (!list || !isSteps(list)) return <Blocks blocks={blocks} />
  const before = blocks.slice(0, at)
  const after = blocks.slice(at + 1)
  return (
    <div className="grid grid-cols-1 gap-8 desktop:gap-10">
      {before.length > 0 && <Blocks blocks={before} />}
      <div className="grid grid-cols-1">
        <Yak
          pose="proud"
          className="mr-6 w-28 justify-self-end tablet:w-36 desktop:-mt-28 desktop:w-44"
        />
        <ol className="grid grid-cols-[repeat(auto-fit,minmax(min(17rem,100%),1fr))] gap-px border border-default bg-(--kec-border-default)">
          {list.items.map((item, index) => (
            <li
              key={index}
              className="flex flex-col gap-6 bg-surface p-6 tablet:min-h-60 tablet:justify-between desktop:p-8"
            >
              <span aria-hidden="true" className="type-display-xl text-(--kec-fg-accent)">
                {index + 1}
              </span>
              <p className="type-heading-md wrap-anywhere">
                <Words text={item} />
              </p>
            </li>
          ))}
        </ol>
      </div>
      {after.length > 0 && <Blocks blocks={after} />}
    </div>
  )
}
