import type { ReactNode } from 'react'
import { Yak, type YakPose } from '@/components/art/yak'
import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'

/** The form on one side, the yak on a dark side. A phone shows only the form. */
export function AccountPage({
  icon,
  title,
  text,
  pose,
  says,
  wide = false,
  children,
}: {
  icon?: IconName
  title: string
  text: ReactNode
  pose: YakPose
  says: string
  /** For scenes, which are wider than they are high. */
  wide?: boolean
  children: ReactNode
}) {
  return (
    <div className="grid min-h-full grid-cols-[minmax(0,1fr)] desktop:min-h-205 desktop:grid-cols-[minmax(0,76fr)_minmax(0,68fr)]">
      <div className="grid content-start justify-items-center px-5 py-16 tablet:px-10 desktop:content-center desktop:px-20">
        <div className="grid w-full max-w-110 grid-cols-[minmax(0,1fr)] gap-6">
          {icon && <Icon name={icon} size="xl" className="size-16" />}
          <h1 className="type-display-lg">{title}</h1>
          <p className="type-body-lg text-muted">{text}</p>
          {children}
        </div>
      </div>
      <div
        data-theme="dark"
        className="flex flex-col items-center justify-center gap-6 bg-canvas px-10 py-16 text-center text-default max-tablet:hidden"
      >
        <Yak pose={pose} className={wide ? 'w-78 desktop:w-123' : 'w-53 desktop:w-85'} />
        <p className="max-w-105 type-heading-lg">{says}</p>
      </div>
    </div>
  )
}
