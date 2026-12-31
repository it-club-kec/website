'use client'

import { useEffect, useRef, type RefObject } from 'react'
import { Button } from '@/components/button'
import { CopyButton } from '@/components/copy-button'

export type NewCode = { name: string; code: string }

/** Stands on the page and not in a dialog, so one wrong press cannot lose the code. */
export function CodePanel({
  made: { name, code },
  opener,
  onDone,
}: {
  made: NewCode
  /** Gets the focus when the panel goes away. */
  opener: RefObject<HTMLButtonElement | null>
  onDone: () => void
}) {
  const title = useRef<HTMLHeadingElement>(null)
  // An effect, because the dialog that closes now gives the focus back first.
  useEffect(() => title.current?.focus(), [])
  return (
    <section
      aria-labelledby="new-code"
      className="grid grid-cols-1 gap-4 border border-default bg-surface p-[min(1.5rem,6.25vw)]"
    >
      <h2
        id="new-code"
        ref={title}
        tabIndex={-1}
        className="type-heading-sm wrap-anywhere outline-none"
      >
        New code of {name}
      </h2>
      <div
        data-theme="light"
        className="flex items-center justify-between gap-2 bg-brand px-[min(1.5rem,5vw)] py-4 text-on-brand"
      >
        <p className="min-w-0 type-heading-lg tabular-nums wrap-anywhere">{code}</p>
        <CopyButton text={code} label="Copy the team code" size="lg" />
      </div>
      <p className="type-body-md text-muted">
        We show this code only once, and nobody can look it up later. Give it to the team now. They
        enter it on the page of their event.
      </p>
      <div>
        <Button
          size="md"
          variant="secondary"
          onClick={() => {
            opener.current?.focus()
            onDone()
          }}
        >
          The team has it
        </Button>
      </div>
    </section>
  )
}
