'use client'

import { useRef, useState } from 'react'
import { Button, IconButton } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { NotSaved, OtherWay, useStillHere } from './dialog-parts'
import { saveResult } from './match-actions'
import type { StaffMatch } from './matches'

const states = { next: 'not played', live: 'still playing', done: 'finished' }
const nameOf = (match: StaffMatch, side: 0 | 1) => match.sides[side]?.name ?? 'Unknown team'
const resultOf = (match: StaffMatch) =>
  match.state === 'next'
    ? `${nameOf(match, 0)} and ${nameOf(match, 1)}, not played`
    : `${nameOf(match, 0)} ${match.score1}, ${nameOf(match, 1)} ${match.score2}, ${states[match.state]}`
const sameTeams = (a: StaffMatch, b: StaffMatch) =>
  a.sides.every((side, index) => side?.id === b.sides[index]?.id)

/** One dialog for a whole list of matches. */
export function useResult() {
  const [match, setMatch] = useState<StaffMatch | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const close = () => setIsOpen(false)
  return {
    isOpen,
    open: (next: StaffMatch) => {
      setMatch(next)
      setIsOpen(true)
    },
    dialog: (
      <Dialog open={isOpen} onClose={close} title="Result">
        {match && <ResultForm match={match} onDone={close} />}
      </Dialog>
    ),
  }
}

/** The dialog makes this new each time it opens. */
function ResultForm({ match: opened, onDone }: { match: StaffMatch; onDone: () => void }) {
  // After somebody else saved first, this is what they saved, and the next press replaces it.
  const [match, setMatch] = useState(opened)
  const [notice, setNotice] = useState<'theirs' | 'other teams' | 'later' | null>(null)
  // After a warning, Enter must not send again what the person has not read yet.
  const [isWarned, setIsWarned] = useState(false)
  const [scores, setScores] = useState([opened.score1 ?? 0, opened.score2 ?? 0].map(String))
  const state = useRef<StaffMatch['state']>('done')
  const clearLater = useRef(false)
  const here = useStillHere()
  const say = useToast()

  function write(side: 0 | 1, value: string) {
    setScores(scores.map((old, index) => (index === side ? value : old)))
    if (notice === 'later') setNotice(null)
    setIsWarned(false)
  }

  const send = async () => {
    const [score1 = '', score2 = ''] = state.current === 'next' ? ['0', '0'] : scores
    const { id, version, sides } = match
    const isMeant = clearLater.current
    clearLater.current = false
    return saveResult({
      ...{ id, version, state: state.current, score1, score2 },
      teams: [sides[0]?.id ?? null, sides[1]?.id ?? null],
      clearLater: isMeant,
    })
  }

  const steppers = ([0, 1] as const).map((side) => {
    const value = Number(scores[side]) || 0
    const name = nameOf(match, side)
    return (
      <div key={side} className="flex max-w-full flex-wrap gap-2">
        <Field
          label={name}
          name={`score${side + 1}`}
          type="number"
          inputMode="numeric"
          min={0}
          max={100_000}
          autoComplete="off"
          value={scores[side]}
          onChange={(event) => write(side, event.target.value)}
          className="contents! wrap-anywhere [&>input]:min-w-0 [&>input]:flex-1 [&>input]:basis-20 [&>label]:basis-full [&>p]:order-last [&>p]:basis-full"
          required
        />
        <div className="flex max-w-full flex-wrap gap-2">
          <IconButton
            variant="secondary"
            size="lg"
            icon="remove"
            label={`One less for ${name}`}
            disabled={value === 0}
            onClick={() => write(side, String(value - 1))}
          />
          <IconButton
            variant="secondary"
            size="lg"
            icon="add"
            label={`One more for ${name}`}
            onClick={() => write(side, String(value + 1))}
          />
        </div>
      </div>
    )
  })

  return (
    <Form
      action={send}
      onDone={(answer) => {
        if (answer.state !== 'saved' && !here.current) {
          return say({
            message: `Not saved: ${nameOf(match, 0)} against ${nameOf(match, 1)}. Open that match again.`,
          })
        }
        if (answer.state !== 'saved') setIsWarned(true)
        if (answer.state === 'later') return setNotice('later')
        if (answer.state === 'theirs') {
          const isOther = !sameTeams(match, answer.match)
          setMatch(answer.match)
          setNotice(isOther ? 'other teams' : 'theirs')
          // Numbers for one team must not end up at another.
          if (isOther) {
            setScores([answer.match.score1 ?? 0, answer.match.score2 ?? 0].map(String))
          }
          return
        }
        if (here.current) onDone()
        say({
          message:
            state.current === 'next'
              ? 'The match counts as not played'
              : `Saved: ${nameOf(match, 0)} ${scores[0]}, ${nameOf(match, 1)} ${scores[1]}`,
        })
      }}
      actions={
        notice === 'later' ? (
          <>
            <Button key="cancel" variant="secondary" onClick={onDone}>
              Cancel
            </Button>
            <OtherWay key="anyway" onChoose={() => (clearLater.current = true)}>
              Change it anyway
            </OtherWay>
          </>
        ) : (
          <>
            <OtherWay
              key={`live ${match.version}`}
              variant="secondary"
              onChoose={() => (state.current = 'live')}
            >
              Still playing
            </OtherWay>
            {isWarned ? (
              <OtherWay key={`done ${match.version}`} onChoose={() => (state.current = 'done')}>
                Finished
              </OtherWay>
            ) : (
              <SubmitButton key="done" onClick={() => (state.current = 'done')}>
                Finished
              </SubmitButton>
            )}
          </>
        )
      }
    >
      {steppers}
      {(notice === 'theirs' || notice === 'other teams') && (
        <NotSaved key={match.version} title="Somebody else saved this match first">
          They saved: {resultOf(match)}. Nothing of yours is saved.{' '}
          {notice === 'theirs'
            ? 'Press a button again to replace their result with yours.'
            : 'The teams changed too, so look at the names and write the result again.'}
        </NotSaved>
      )}
      {notice === 'later' && (
        <NotSaved title="The next match has started already">
          Nothing is saved yet. With this change another team belongs in the next match. Its result
          and the points for it are taken back, and the same for every match after it.
        </NotSaved>
      )}
      {match.state !== 'next' && notice !== 'later' && (
        <OtherWay
          key={`next ${match.version}`}
          variant="ghost"
          onChoose={() => (state.current = 'next')}
          className="justify-self-start"
        >
          Take the result away
        </OtherWay>
      )}
    </Form>
  )
}
