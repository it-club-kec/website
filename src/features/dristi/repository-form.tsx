'use client'

import type { Route } from 'next'
import { useState } from 'react'
import { ButtonLink } from '@/components/button'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { Icon } from '@/components/icon'
import { takeFocus } from '@/features/site/sent'
import { arenaStage } from './stage'
import { connectOwnRepository } from './actions'
import { codeField } from './code-field'
import { useNow } from '@/lib/use-now'
import { formatMoment } from '@/lib/time'

export function RepositoryForm({
  event,
  madeAt,
}: {
  event: { slug: string; startsAt: string; endsAt: string }
  madeAt: number
}) {
  const now = useNow(madeAt, [Date.parse(event.startsAt), Date.parse(event.endsAt)])
  const [done, setDone] = useState<{ team: string; repository: string } | null>(null)
  const stage = arenaStage(event, now)
  const board = (
    <ButtonLink href={`/events/${event.slug}/board` as Route} iconAfter="arrow-forward">
      See the board
    </ButtonLink>
  )
  if (done) {
    return (
      <div className="grid grid-cols-1 justify-items-start gap-4 wrap-anywhere">
        <Icon name="check-circle" className="size-16 text-accent" />
        <h2 ref={takeFocus} tabIndex={-1} className="type-heading-xl outline-none">
          Your repository is in
        </h2>
        <p className="type-body-lg text-muted">
          We count the commits of {done.team} in github.com/{done.repository}. New ones show on the
          board after a minute or two.
        </p>
        {board}
      </div>
    )
  }
  if (stage !== 'on') {
    return (
      <div className="grid grid-cols-1 justify-items-start gap-4">
        <h2 className="type-heading-xl">
          {stage === 'before' ? 'Not yet' : 'The hackathon is over'}
        </h2>
        <p className="type-body-lg text-muted">
          {stage === 'before'
            ? `You can add your repository when the hackathon starts, on ${formatMoment(event.startsAt)}.`
            : 'Repositories cannot change any more.'}
        </p>
        {board}
      </div>
    )
  }
  return (
    <Form
      action={connectOwnRepository}
      extra={{ event: event.slug }}
      onDone={setDone}
      submit="Add the repository"
      submitIcon="arrow-forward"
    >
      <Field {...codeField} required />
      <Field
        label="Link of your repository"
        name="repository"
        placeholder="https://github.com/team/project"
        hint="It must be public. Only commits on its main branch count."
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={300}
        required
      />
      <HumanCheck />
    </Form>
  )
}
