import type { ReactNode } from 'react'
import { Icon } from '../icon'
import type { IconName } from '../icon-names'

/** A list of lines with a picture in front, inside a `Box`. */
export function Rows({ children }: { children: ReactNode }) {
  return <ul className="-mt-3">{children}</ul>
}

/** `strong` is for something to do, with its button in `children`. The other look is for news. */
export function Row({
  icon,
  title,
  text,
  strong = false,
  children,
}: {
  icon: IconName
  title: ReactNode
  text: ReactNode
  strong?: boolean
  children?: ReactNode
}) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-default py-4 last:border-b-0 last:pb-0">
      <Icon
        name={icon}
        size={strong ? 'lg' : 'md'}
        className={strong ? undefined : 'text-(--kec-fg-accent)'}
      />
      <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
        <p className={strong ? 'type-label-lg' : 'type-body-md'}>{title}</p>
        <p className="type-body-sm text-muted">{text}</p>
      </div>
      {children}
    </li>
  )
}
