import type { Route } from 'next'
import Link from 'next/link'
import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'
import type { Challenge } from './board'
import { categoryName } from './words'

/** One column for each category. `solved` are the challenges of the team of this device. */
export function ChallengeGrid({
  challenges,
  solved,
}: {
  challenges: Challenge[]
  solved: number[]
}) {
  const categories = [...new Set(challenges.map(({ category }) => category))]
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(4.75rem,100%),1fr))] gap-2 tablet:gap-4">
      {categories.map((category) => (
        <section key={category} className="grid grid-cols-1 content-start gap-2 tablet:gap-4">
          <h3 className="type-label-lg wrap-anywhere">{categoryName(category)}</h3>
          <ul className="grid grid-cols-1 gap-2 tablet:gap-4">
            {challenges
              .filter((challenge) => challenge.category === category)
              .map(({ id, slug, title, points }) => {
                const isSolved = solved.includes(id)
                return (
                  <li key={id}>
                    <Link
                      href={`/dristi/ctf/${slug}` as Route}
                      prefetch={false}
                      className={cx(
                        'relative grid h-12 place-items-center border type-label-lg tabular-nums transition-[background-color,border-color,color] duration-hover tablet:h-18',
                        isSolved
                          ? 'border-transparent bg-brand text-on-brand'
                          : 'border-control text-muted hover:border-strong hover:bg-quiet-hover hover:text-default active:bg-quiet-pressed',
                      )}
                    >
                      <span className="sr-only">{title}, </span>
                      {points}
                      <span className="sr-only"> points{isSolved && ', solved by your team'}</span>
                      {isSolved && (
                        <Icon name="check" className="absolute top-0.5 right-0.5 size-4" />
                      )}
                    </Link>
                  </li>
                )
              })}
          </ul>
        </section>
      ))}
    </div>
  )
}
