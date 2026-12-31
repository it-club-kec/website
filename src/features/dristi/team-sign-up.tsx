'use client'

import type { Route } from 'next'
import type { ReactNode } from 'react'
import { ButtonLink } from '@/components/button'
import { RegistrationStatus } from '@/components/cards/registration-status'
import { registrationChanges, type EventSummary } from '@/features/events/event'
import { signUpNow } from '@/features/registration/sign-up-now'
import { useNow } from '@/lib/use-now'
import { addressesOf, type Arena } from './arena'

/** On the page of an event that is part of Dristi: a team registers there, not one person here. */
export function TeamSignUp({
  event,
  arena,
  links = arena ? addressesOf({ arena, slug: '' }) : undefined,
  isOn,
  madeAt,
  facts,
  calendar,
}: {
  event: Pick<EventSummary, 'startsAt' | 'endsAt' | 'registration'>
  /** Null for the festival itself. */
  arena: Arena | null
  /** Of an event that is part of Dristi, or of one with teams of its own. */
  links?: { board: Route; register: Route }
  isOn: boolean
  madeAt: number
  facts: ReactNode
  calendar: ReactNode
}) {
  const now = useNow(madeAt, registrationChanges(event))
  const { state, label, title, message, canSend } = signUpNow(event, now, isOn)
  const isOver = state === 'over'
  if (!links) {
    return (
      <>
        {facts}
        <ButtonLink href="/dristi" prefetch={false} iconAfter="arrow-forward">
          See everything about it
        </ButtonLink>
        {!isOver && calendar}
      </>
    )
  }
  return (
    <>
      {facts}
      {state === 'none' ? (
        <p>
          {title}. {message}
        </p>
      ) : (
        <RegistrationStatus state={state} label={label} title={title} message={message} />
      )}
      {canSend && (
        <ButtonLink href={links.register} prefetch={false} iconAfter="arrow-forward">
          Register a team
        </ButtonLink>
      )}
      <ButtonLink href={links.board} prefetch={false} variant={canSend ? 'secondary' : 'primary'}>
        See the board
      </ButtonLink>
      {!isOver && calendar}
    </>
  )
}
