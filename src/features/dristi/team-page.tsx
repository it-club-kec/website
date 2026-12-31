import type { ReactNode } from 'react'

/** A headline on the left and a form on the right. */
export function TeamPage({
  title,
  intro,
  children,
}: {
  title: ReactNode
  intro: ReactNode
  children: ReactNode
}) {
  return (
    <div className="page-width section-space">
      <div className="grid grid-cols-1 gap-10 desktop:grid-cols-2 desktop:items-start desktop:gap-20">
        <div className="grid grid-cols-1 gap-6">
          <h1 className="type-display-xl wrap-anywhere">{title}</h1>
          <div className="grid max-w-120 grid-cols-1 gap-4 type-body-lg text-muted">{intro}</div>
        </div>
        <div className="grid grid-cols-1 gap-6 border border-default bg-surface wrap-anywhere px-[min(1.25rem,5vw)] py-6 tablet:p-10">
          {children}
        </div>
      </div>
    </div>
  )
}
