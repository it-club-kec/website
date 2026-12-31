import type { ReactNode } from 'react'

/** Large buttons, the safe one first. On a phone they stack, on a computer they are smaller. */
export function ActionRow({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col-reverse gap-3 tablet:flex-row tablet:flex-wrap tablet:justify-end tablet:*:min-h-10 tablet:*:px-4 tablet:*:type-label-md">
      {children}
    </div>
  )
}
