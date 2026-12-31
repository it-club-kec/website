import type { Route } from 'next'
import { ButtonLink } from '@/components/button'

/** The rules of an event are on its own page, where staff write them. */
export function RulesBand({ slug, place }: { slug: string; place: string }) {
  return (
    <section className="page-width flex flex-col items-start gap-8 section-space tablet:flex-row tablet:flex-wrap tablet:items-center tablet:justify-between">
      <div className="grid min-w-0 grid-cols-1 gap-2">
        <h2 className="type-heading-xl">Before you play</h2>
        <p className="type-body-lg text-muted">
          {place && `It happens here: ${place}. `}Read the rules and the plan first.
        </p>
      </div>
      <ButtonLink href={`/events/${slug}` as Route} variant="secondary" iconAfter="arrow-forward">
        Read the rules
      </ButtonLink>
    </section>
  )
}
