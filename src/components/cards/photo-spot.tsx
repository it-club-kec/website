'use client'

import { lazy, Suspense, type ComponentProps } from 'react'

const MascotOrPhoto = lazy(() =>
  import('./mascot-or-photo').then((file) => ({ default: file.MascotOrPhoto })),
)

/** Loads the code for the real photo only where a person has one, so Home stays light. */
export function PhotoSpot(props: ComponentProps<typeof MascotOrPhoto>) {
  return (
    <Suspense fallback={props.children}>
      <MascotOrPhoto {...props} />
    </Suspense>
  )
}
