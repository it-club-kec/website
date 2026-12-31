'use client'

import type { Route } from 'next'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Yak } from '@/components/art/yak'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { Field } from '@/components/field'
import { formatDay } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { checkCertificate } from './public-actions'
import type { CheckedPublic } from './schema-public'

/** The link on the paper carries the number after "#", so our logs never hold who was checked. */
export function CheckForm() {
  const input = useRef<HTMLInputElement>(null)
  const [found, setFound] = useState<CheckedPublic | null | undefined>()
  const { run, pending, message, fields } = useAction(
    checkCertificate,
    (answer) => setFound(answer.found),
    () => setFound(undefined),
  )
  const start = useRef(run)
  useEffect(() => {
    const fromLink = () => {
      const number = decodeURIComponentSafe(location.hash.slice(1)).slice(0, 60)
      if (!number || !input.current) return
      input.current.value = number
      start.current({ number })
    }
    fromLink()
    addEventListener('hashchange', fromLink)
    return () => removeEventListener('hashchange', fromLink)
  }, [])

  return (
    <>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          run({ number: input.current?.value ?? '' })
        }}
        className="grid grid-cols-1 items-start gap-4 tablet:grid-cols-[minmax(0,25rem)_auto] tablet:justify-start"
      >
        <Field
          ref={input}
          label="Certificate number"
          name="number"
          placeholder="WS27-7K4M-Q9"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={60}
          error={fields.number}
        />
        <Button type="submit" loading={pending} className="justify-self-start tablet:mt-7">
          Check
        </Button>
      </form>
      <div role="status" className="grid grid-cols-1 empty:hidden">
        {message && !fields.number && <Alert tone="warning" title={message} />}
        {!message && found && <Real {...found} />}
        {!message && found === null && (
          <Answer pose="thinking" badge={<Badge tone="danger">Not valid</Badge>} title="Not valid">
            We have no certificate with this number. Look at it once more, letter by letter.
          </Answer>
        )}
      </div>
    </>
  )
}

function decodeURIComponentSafe(text: string) {
  try {
    return decodeURIComponent(text)
  } catch {
    return ''
  }
}

const Real = ({ number, name, event, date, slug }: CheckedPublic) => (
  <Answer pose="happy" badge={<Badge tone="success">Real</Badge>} title={name}>
    {event}. Given on {formatDay(`${date}T12:00:00Z`)}. Number {number}.
    {slug && (
      <Link
        href={`/events/${slug}` as Route}
        className="mt-3 block w-fit underline underline-offset-4"
      >
        See the event
      </Link>
    )}
  </Answer>
)

function Answer({
  pose,
  badge,
  title,
  children,
}: {
  pose: 'happy' | 'thinking'
  badge: React.ReactNode
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-start gap-6 border border-strong bg-surface p-[min(1.875rem,6vw)] tablet:flex-row tablet:items-center">
      <div aria-hidden="true" className="aspect-6/5 w-36 shrink-0">
        <Yak pose={pose} />
      </div>
      <div className="grid min-w-0 justify-items-start gap-2 wrap-anywhere">
        {badge}
        <h2 className="type-heading-xl">{title}</h2>
        <div className="type-body-lg text-muted">{children}</div>
      </div>
    </div>
  )
}
