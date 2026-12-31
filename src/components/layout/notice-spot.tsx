'use client'

import { lazy, Suspense, type ComponentProps } from 'react'

const NoticeDialog = lazy(() =>
  import('./notice-dialog').then((file) => ({ default: file.NoticeDialog })),
)

/** Most days there is no notice, and then nobody loads the code for it. */
export function NoticeSpot(props: ComponentProps<typeof NoticeDialog>) {
  return (
    <Suspense>
      <NoticeDialog {...props} />
    </Suspense>
  )
}
