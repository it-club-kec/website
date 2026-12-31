'use client'

import { lazy, Suspense, type ComponentProps } from 'react'

const Word = lazy(() =>
  import('./explained-word').then(({ ExplainedWord }) => ({ default: ExplainedWord })),
)

/** Only pages with such a word load its script. */
export function ExplainedWord(props: ComponentProps<typeof Word>) {
  return (
    <Suspense fallback={props.children}>
      <Word {...props} />
    </Suspense>
  )
}
