'use client'

import { useId, useState, useSyncExternalStore } from 'react'
import { Button } from '@/components/button'
import { useTour } from './tour'

/** A higher number offers the tour once more to everybody. */
const version = '1'
/** For a browser that keeps nothing: at least until the page is loaded again. */
let answeredBy = ''

const keyOf = (person: string) => `tour-offer/${person}`

function isAnswered(person: string) {
  try {
    return answeredBy === person || localStorage.getItem(keyOf(person)) === version
  } catch {
    return answeredBy === person
  }
}

function remember(person: string) {
  answeredBy = person
  try {
    localStorage.setItem(keyOf(person), version)
  } catch {
    // Storage can be switched off or full.
  }
}

const never = () => () => {}

/** Kept for each person, because people share the computer of the club. */
export function TourOffer({ person }: { person: string }) {
  const id = useId()
  const { start, around } = useTour()
  const isOld = useSyncExternalStore(
    never,
    () => isAnswered(person),
    () => true,
  )
  const [isGone, setIsGone] = useState(false)
  if (isOld || isGone) return null

  function answer() {
    remember(person)
    document.getElementById('content')?.focus({ preventScroll: true })
    setIsGone(true)
  }

  return (
    <section
      aria-labelledby={id}
      className="flex flex-col gap-4 border border-default bg-surface p-[min(1.5rem,6.25vw)] tablet:flex-row tablet:items-center"
    >
      <div className="min-w-0 grow">
        <p id={id} className="type-heading-sm">
          New here?
        </p>
        <p className="text-muted">We can show you where everything is. It takes about a minute.</p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button variant="secondary" size="md" onClick={answer}>
          Not now
        </Button>
        <Button
          size="md"
          onClick={() => {
            answer()
            void start(around)
          }}
        >
          Show me around
        </Button>
      </div>
    </section>
  )
}
