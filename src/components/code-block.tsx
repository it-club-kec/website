import { cx } from '@/lib/cx'
import { CopyButton } from './copy-button'
import { Icon } from './icon'

/** A name such as index.html means a file, and "Terminal" a command. Everything else is a plain title. */
function kindOf(title: string) {
  if (/^[\w-][\w./-]*\.[a-z]\w{0,7}$/i.test(title)) return 'file'
  return /^terminal$/i.test(title) ? 'terminal' : 'plain'
}

/** Always dark, in both themes, like the design. Only for code. */
export function CodeBlock({
  title = 'Code',
  code,
  className,
}: {
  title?: string
  code: string
  className?: string
}) {
  const kind = kindOf(title)
  return (
    <figure
      data-theme="dark"
      className={cx(
        'grid grid-cols-1 border border-default bg-subtle text-default whitespace-normal',
        className,
      )}
    >
      <figcaption className="flex min-h-12 items-stretch gap-2 border-b border-default bg-surface pr-3 type-label-md">
        {kind === 'file' ? (
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 pr-2">
            <span className="flex min-h-12 max-w-full items-center gap-2 border-t-2 border-(--kec-bg-brand) bg-subtle px-4">
              <Icon name="article" className="shrink-0 text-accent" />
              <span className="min-w-0 type-code wrap-anywhere">{title}</span>
            </span>
            <span className="text-muted max-tablet:sr-only">Write this into the file</span>
          </span>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-2 px-4 text-muted">
            {kind === 'terminal' && <Icon name="terminal" className="shrink-0 text-accent" />}
            <span className="min-w-0 wrap-anywhere">
              {kind === 'terminal' ? 'Type this in the terminal' : title}
            </span>
          </span>
        )}
        <span className="self-center">
          <CopyButton text={code} label="Copy the code" size="sm" />
        </span>
      </figcaption>
      <pre
        role="region"
        aria-label={title}
        tabIndex={0}
        className="overflow-x-auto px-4 py-5 type-code focus-visible:-outline-offset-3"
      >
        <code className={cx('type-code', kind === 'file' && '[counter-reset:line]')}>
          {kind === 'file'
            ? code.split('\n').map((line, index, all) => (
                <span
                  key={index}
                  className="before:mr-5 before:inline-block before:w-[2ch] before:text-right before:text-muted before:content-[counter(line)] before:[counter-increment:line]"
                >
                  {line}
                  {index < all.length - 1 && '\n'}
                </span>
              ))
            : code}
        </code>
      </pre>
    </figure>
  )
}
