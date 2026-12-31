import Link from 'next/link'
import { FlagCheck } from './flag-check'

/** The address of the article that sends people to look for these flags. With another one the box is gone. */
export const firstFlagsSlug = 'your-first-three-flags'

/** Three flags for people who never played a CTF. The first is said in the console, see flag-check.tsx. */
export function FirstFlags() {
  return (
    <section
      aria-labelledby="your-flags"
      className="mt-12 grid grid-cols-1 gap-6 border border-default bg-surface p-[min(1.5rem,5vw)] tablet:p-8"
    >
      <div className="grid grid-cols-1 gap-2">
        <h2 id="your-flags" className="scroll-mt-6 type-heading-lg">
          Your flags
        </h2>
        <p className="text-muted">
          Found one? Paste it here. This sentence is boring, and there is nothing to see at its end
          <Link
            href="/secret-door"
            prefetch={false}
            aria-label="A secret door"
            className="-m-3 inline-block p-3 leading-none outline-offset-[-6px] hover:text-accent"
          >
            .
          </Link>
        </p>
      </div>
      <div hidden data-for="the curious">
        You read the code of a page instead of the page. Flag: {'KEC{you_read_the_source}'}
      </div>
      <FlagCheck />
    </section>
  )
}
