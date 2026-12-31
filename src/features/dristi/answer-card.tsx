'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { takeFocus } from '@/features/site/sent'
import { SwitchedOff } from '@/features/site/switched-off'
import { submitFlag, type FlagAnswer } from './actions'
import type { Team } from './arena'
import type { Challenge } from './board'
import { codeField } from './code-field'
import { ForgetTeam } from './forget-team'
import { forgetTeamHere, rememberTeam } from './use-team'
import { useArena, type ArenaPage } from './use-arena'
import { count } from './words'

type Props = ArenaPage<'ctf'> & {
  /** The off switch of the club. */
  flagsOn: boolean
  challenge: { id: number; slug: string; points: number; closesAt: string }
}

/** A new `key` empties the form for the next visit. */
export function AnswerCard(props: Props) {
  return <Card key={useRouter().bfcacheId} {...props} />
}

type Solved = Extract<FlagAnswer, { result: 'solved' }>

function Card({ challenge, flagsOn, ...page }: Props) {
  const { board, now, team } = useArena('ctf', page)
  const [solved, setSolved] = useState<Solved | null>(null)
  const [answer, setAnswer] = useState<FlagAnswer['result'] | null>(null)
  const [isTyping, setTyping] = useState(false)
  const { id, points, closesAt } = challenge

  const own = board?.teams.find((row) => row.id === (solved?.team.id ?? team?.id))
  const isSolved = solved !== null || answer === 'already' || Boolean(own?.solved.includes(id))
  if (isSolved) {
    const found = new Set([...(own?.solved ?? []), id])
    const next = board?.challenges.find((other) => !found.has(other.id))
    return (
      <Found
        isNew={answer !== null || isTyping}
        points={points}
        place={solved?.place}
        next={next}
      />
    )
  }

  const solvers = board?.challenges.find((other) => other.id === id)?.solvers ?? 0
  const isClosed = answer === 'closed' || now >= Date.parse(closesAt)
  const end =
    answer === 'taken_back'
      ? 'An organizer took these points back. This flag does not count again.'
      : isClosed && 'This challenge is closed. No more flags count.'
  return (
    <section
      // A teammate can solve it meanwhile. Then the card changes, and the focus must not get lost.
      onFocus={() => setTyping(true)}
      onBlur={() => setTyping(false)}
      className="grid grid-cols-1 gap-6 border border-default bg-surface p-[min(1.5rem,7.5vw)]"
    >
      <h2 className="type-heading-md">Your answer</h2>
      {end ? (
        <p
          ref={answer || isTyping ? takeFocus : undefined}
          tabIndex={-1}
          className="text-muted outline-none"
        >
          {end}
        </p>
      ) : !flagsOn ? (
        <SwitchedOff what="Sending flags" />
      ) : (
        <Form
          action={submitFlag}
          onDone={(result) => {
            if ('team' in result) rememberTeam(result.team)
            else forgetTeamHere('ctf')
            if (result.result === 'solved') setSolved(result)
            setAnswer(result.result)
          }}
          extra={team ? { challenge: id, code: '' } : { challenge: id }}
          submit="Submit flag"
          submitIcon="arrow-forward"
        >
          {team ? (
            <Playing team={team} />
          ) : (
            <Field
              {...codeField}
              hint="Once on this device. Your team leader has it."
              error={answer === 'no_team' ? 'Enter your team code first.' : undefined}
              required
            />
          )}
          <Field
            label="Flag"
            name="flag"
            placeholder="KEC{...}"
            hint="Your team can try 6 times a minute."
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            maxLength={500}
            required
          />
          <HumanCheck />
        </Form>
      )}
      <p className="text-muted">
        {solvers > 0 ? `${count(solvers, 'team')} solved this` : 'No team solved this yet'}
      </p>
    </section>
  )
}

function Playing({ team }: { team: Team }) {
  return (
    <div className="grid grid-cols-1 gap-1">
      <p className="type-label-md">Team</p>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border border-default bg-subtle px-3 py-2">
        <p className="min-w-0 type-label-lg wrap-anywhere">{team.name}</p>
        <ForgetTeam arena="ctf" />
      </div>
      <p className="type-body-sm text-muted">Remembered on this device.</p>
    </div>
  )
}

/** `isNew` while the visitor is in the form: then a screen reader says it. Otherwise the team solved it before. */
function Found({
  isNew,
  points,
  place,
  next,
}: {
  isNew: boolean
  points: number
  place?: number
  next?: Challenge
}) {
  return (
    <section
      data-theme="light"
      className="grid grid-cols-1 gap-6 bg-accent p-[min(1.5rem,7.5vw)] text-on-brand"
    >
      <Yak pose="happy" className="w-44.5 max-w-full" />
      <h2
        ref={isNew ? takeFocus : undefined}
        tabIndex={-1}
        className="type-display-lg outline-none"
      >
        Flag found
      </h2>
      <p className="type-body-lg">
        {place === undefined
          ? 'Your team solved this. Each flag counts once.'
          : `${count(points, 'point')} for your team. You are now in place ${place}.`}
      </p>
      <ButtonLink
        href={(next ? `/dristi/ctf/${next.slug}` : '/dristi/ctf') as Route}
        iconAfter="arrow-forward"
      >
        {next ? 'Next challenge' : 'See the board'}
      </ButtonLink>
    </section>
  )
}
