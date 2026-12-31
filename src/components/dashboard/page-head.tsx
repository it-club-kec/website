import type { ReactNode } from 'react'
import { PageTour } from '@/features/tour/page-tour'
import type { Step } from '@/features/tour/step'

/** The top of a dashboard page. `children` are its buttons, size "md", the main one last. */
export function PageHead({
  title,
  text,
  tour,
  children,
}: {
  title: string
  text?: ReactNode
  /** From `features/tour/steps`. Gives the page its button "How this page works". */
  tour?: readonly Step[]
  children?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center">
      <div className="grid min-w-0 grow grid-cols-1 gap-1">
        <h1 className="type-heading-lg wrap-anywhere tablet:type-heading-xl">{title}</h1>
        {text && <p className="type-body-md wrap-anywhere text-muted">{text}</p>}
        {tour && <PageTour steps={tour} />}
      </div>
      {children && (
        <div data-tour="page-buttons" className="flex shrink-0 flex-wrap gap-2 tablet:gap-4">
          {children}
        </div>
      )}
    </div>
  )
}
