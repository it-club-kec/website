'use client'

import type { Route } from 'next'
import { useEffect, useRef } from 'react'
import { Alert } from '../alert'
import { TextLink } from '../link'

/**
 * For the top of a form with `useEditing`, after somebody else saved first. `parts` are the names of
 * what both people changed. Their version stays on the server until the next save, so the link shows it.
 */
export function EditedTogether({ parts, theirs }: { parts: string[]; theirs: Route }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => box.current?.focus(), [])
  return (
    <div ref={box} tabIndex={-1} className="outline-none">
      <Alert tone="warning" title="Somebody else saved this while you were writing" live>
        <p>
          Nothing is lost and nothing of yours is saved yet. The form now holds your changes and
          theirs. Look at it, then save again.
        </p>
        {parts.length > 0 && (
          <p className="mt-2">
            You both changed: {parts.join(', ')}. Your words are in the form.{' '}
            <TextLink look="inline" href={theirs} target="_blank">
              Open their version in a new tab
            </TextLink>
          </p>
        )}
      </Alert>
    </div>
  )
}
