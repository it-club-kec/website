'use client'

import { ErrorScreen } from '@/components/layout/error-screen'
import { RootDocument } from './root-document'

const button =
  'inline-flex h-12 items-center border px-6 type-label-lg transition-[background-color,border-color,scale] duration-hover active:scale-97 active:duration-press motion-reduce:active:scale-100'

/**
 * For when the header, the footer or a layout itself breaks. It replaces the whole page, in both halves of the
 * app. Every page loads this file, so it draws its two buttons itself: `Button` would add 4 KB to each page.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <RootDocument>
      <title>Something broke | KEC IT Club</title>
      <main className="flex min-h-dvh flex-col justify-center">
        <ErrorScreen kind="broken">
          <button
            type="button"
            onClick={() => retry()}
            className={`${button} border-transparent bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed`}
          >
            Try again
          </button>
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- the app is broken, so this loads it afresh */}
          <a
            href="/"
            className={`${button} border-control bg-quiet hover:border-strong hover:bg-quiet-hover active:bg-quiet-pressed`}
          >
            Go home
          </a>
        </ErrorScreen>
      </main>
    </RootDocument>
  )
}
