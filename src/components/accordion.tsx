import type { ReactNode } from 'react'
import { Icon } from './icon'

const smoothOpening =
  '[interpolate-size:allow-keywords] details-content:h-0 details-content:overflow-y-clip details-content:opacity-0 details-content:transition-[height,opacity,content-visibility] details-content:transition-discrete details-content:duration-close open:details-content:h-auto open:details-content:opacity-100 open:details-content:duration-open motion-reduce:details-content:transition-[opacity,content-visibility]'

/** One question. Browsers that cannot animate it open it at once. */
export function Accordion({
  question,
  open,
  children,
}: {
  question: string
  open?: boolean
  children: ReactNode
}) {
  return (
    <details
      open={open}
      className={`group border-b border-default transition-[border-color] duration-hover hover:border-strong ${smoothOpening}`}
    >
      <summary className="flex cursor-pointer list-none items-center gap-4 py-4 type-heading-sm select-none [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">{question}</span>
        <Icon name="add" size="lg" className="group-open:hidden" />
        <Icon name="remove" size="lg" className="hidden group-open:block" />
      </summary>
      <div className="pb-4 text-muted">{children}</div>
    </details>
  )
}
