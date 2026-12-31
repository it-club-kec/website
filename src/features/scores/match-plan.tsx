'use client'

import { useState } from 'react'
import { Button } from '@/components/button'
import { ChipGroup } from '@/components/choice'
import { Dialog } from '@/components/dialog'
import { Field, Select } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { Question, useStillHere } from './dialog-parts'
import { comesFromMatch, mostTeams } from './knockout'
import { changeMatch, planGame, removeGame } from './match-actions'
import type { TeamChoice } from './match-list'
import type { StaffMatch } from './matches'
import { inputMoment } from './moment'

type Plan = { game: string; teams: string[]; starts?: string; minutes?: string }

type Planning = {
  event: number
  teams: TeamChoice[]
  /** Planned already, so their names are taken. */
  games: string[]
  onClose: () => void
}

export function PlanGame({ open, ...rest }: Planning & { open: boolean }) {
  return (
    <Dialog open={open} onClose={rest.onClose} title="Plan a game">
      <PlanForm {...rest} />
    </Dialog>
  )
}

/** The dialog makes this new each time it opens. */
function PlanForm({ event, teams, games, onClose }: Planning) {
  const here = useStillHere()
  const say = useToast()
  return (
    <Form
      action={(typed: Plan) => planGame({ ...typed, event })}
      onDone={() => {
        if (here.current) onClose()
        say({ message: 'The matches are planned' })
      }}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton>Draw the matches</SubmitButton>
        </>
      }
    >
      <Field
        label="Game"
        name="game"
        placeholder="Chess"
        hint={games.length > 0 ? `Planned already: ${games.join(', ')}.` : undefined}
        autoComplete="off"
        maxLength={40}
        required
      />
      <Teams teams={teams} />
      <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
        <Field
          label="First match"
          name="starts"
          type="datetime-local"
          hint="You can leave this empty."
        />
        <Field
          label="Minutes for each match"
          name="minutes"
          type="number"
          inputMode="numeric"
          min={1}
          max={600}
          defaultValue={20}
        />
      </div>
      <p className="text-muted">
        The website draws who plays whom. The winner goes on to the next round. With a number of
        teams other than 2, 4, 8, 16 and so on, some teams start one round later.
      </p>
    </Form>
  )
}

function Teams({ teams }: { teams: TeamChoice[] }) {
  const [chosen, setChosen] = useState<'all' | 'none'>(teams.length > mostTeams ? 'none' : 'all')
  // The key puts all chips into their first state again.
  const [round, setRound] = useState(0)
  const choose = (next: typeof chosen) => () => {
    setChosen(next)
    setRound(round + 1)
  }
  return (
    <div className="grid grid-cols-1 gap-3">
      <ChipGroup
        key={round}
        label="Teams that play"
        name="teams"
        options={teams.map(({ id, name }) => ({ value: String(id), label: name }))}
        defaultValue={chosen === 'all' ? teams.map(({ id }) => String(id)) : []}
      />
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" size="sm" onClick={choose('all')}>
          All teams
        </Button>
        <Button variant="secondary" size="sm" onClick={choose('none')}>
          No team
        </Button>
      </div>
    </div>
  )
}

/** One dialog for all games, because the box of a game goes away with its matches. */
export function useGameRemoval(event: number) {
  const [game, setGame] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const close = () => setIsOpen(false)
  return {
    isOpen,
    open: (next: string) => {
      setGame(next)
      setIsOpen(true)
    },
    dialog: (
      <Dialog open={isOpen} onClose={close} title={`Remove the matches of ${game}?`}>
        <Question
          action={() => removeGame({ event, game })}
          onDone={() => say({ message: `${game} has no matches now` })}
          onClose={close}
          button="Remove"
          danger
        >
          <p className="text-muted">
            All matches of this game go away, with their times. You cannot bring them back, but you
            can plan the game again. That is a new draw.
          </p>
        </Question>
      </Dialog>
    ),
  }
}

/** One dialog for the time and the teams of any match that is not played. */
export function useMatchChange({ matches, teams }: { matches: StaffMatch[]; teams: TeamChoice[] }) {
  const [match, setMatch] = useState<StaffMatch | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const close = () => setIsOpen(false)
  const others = matches.filter(({ game, id }) => game === match?.game && id !== match.id)
  return {
    isOpen,
    open: (next: StaffMatch) => {
      setMatch(next)
      setIsOpen(true)
    },
    dialog: (
      <Dialog open={isOpen} onClose={close} title="Change the match">
        {match && <ChangeForm match={match} others={others} teams={teams} onClose={close} />}
      </Dialog>
    ),
  }
}

/** The dialog makes this new each time it opens. */
function ChangeForm({
  match,
  others,
  teams,
  onClose,
}: {
  match: StaffMatch
  others: StaffMatch[]
  teams: TeamChoice[]
  onClose: () => void
}) {
  const here = useStillHere()
  const say = useToast()
  return (
    <Form
      action={(typed: { team1?: string; team2?: string; starts?: string }) =>
        changeMatch({ ...typed, id: match.id, version: match.version })
      }
      onDone={() => {
        if (here.current) onClose()
        say({ message: 'Saved' })
      }}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <SubmitButton>Save</SubmitButton>
        </>
      }
    >
      {([1, 2] as const).map((number) => {
        const side = match.sides[number - 1]
        const label = number === 1 ? 'First team' : 'Second team'
        if (comesFromMatch(match, number, others)) {
          return (
            <div key={number} className="grid gap-1">
              <p className="type-label-md">{label}</p>
              <p className="type-body-md text-muted wrap-anywhere">
                {side?.name ?? 'The winner of an earlier match'}
              </p>
            </div>
          )
        }
        const listed = teams.some(({ id }) => id === side?.id)
        return (
          <Select
            key={number}
            label={label}
            name={`team${number}`}
            placeholder="To be decided"
            options={[...(side && !listed ? [side] : []), ...teams].map(({ id, name }) => ({
              value: String(id),
              label: name,
            }))}
            defaultValue={side?.id ?? ''}
          />
        )
      })}
      <Field
        label="Starts"
        name="starts"
        type="datetime-local"
        defaultValue={inputMoment(match.at)}
        hint="Leave empty when nobody knows it yet."
      />
    </Form>
  )
}
