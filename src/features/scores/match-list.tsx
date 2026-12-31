'use client'

import { useRef, useState } from 'react'
import { Button, IconButton } from '@/components/button'
import { Badge } from '@/components/badge'
import { LiveBadge } from '@/components/cards/live-badge'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { Icon } from '@/components/icon'
import { brackets, winnerOf } from '@/features/dristi/bracket'
import { cx } from '@/lib/cx'
import { formatMoment } from '@/lib/time'
import { useFocusAfter } from './dialog-parts'
import type { StaffMatch } from './matches'
import { PlanGame, useGameRemoval, useMatchChange } from './match-plan'
import { useResult } from './result-dialog'

const inFront = 4
export type TeamChoice = { id: number; name: string }

/** Everything of the games day: what is played now, then each game with its rounds. */
export function MatchList({
  event,
  teams,
  matches,
}: {
  event: number
  teams: TeamChoice[]
  matches: StaffMatch[]
}) {
  const [isPlanning, setIsPlanning] = useState(false)
  const result = useResult()
  const change = useMatchChange({ matches, teams })
  const removal = useGameRemoval(event)
  const planButton = useRef<HTMLButtonElement>(null)
  // A card leaves "Now and next" with its result, and a game leaves with its matches.
  useFocusAfter(
    isPlanning || result.isOpen || change.isOpen || removal.isOpen,
    () => planButton.current,
  )
  const games = brackets(matches)
  const known = new Map(matches.map((match) => [match.id, match]))

  const ready = matches
    .filter(({ state, sides }) => state !== 'done' && sides.every(Boolean))
    .sort(
      (a, b) =>
        Number(b.state === 'live') - Number(a.state === 'live') ||
        (a.at ? Date.parse(a.at) : Infinity) - (b.at ? Date.parse(b.at) : Infinity) ||
        a.round - b.round ||
        a.slot - b.slot,
    )
    .slice(0, inFront)
  const card = (match: StaffMatch, title: string) => (
    <MatchCard
      key={match.id}
      match={match}
      title={title}
      onResult={() => result.open(match)}
      onChange={() => change.open(match)}
    />
  )
  const numbers = new Map(
    games.flatMap(({ rounds }) =>
      rounds.flatMap(({ cells }) =>
        cells.flatMap((cell) => (cell?.match ? [[cell.match.id, cell.number] as const] : [])),
      ),
    ),
  )
  const plan = (
    <Button
      ref={planButton}
      size={games.length > 0 ? 'md' : 'lg'}
      variant={games.length > 0 ? 'secondary' : 'primary'}
      onClick={() => setIsPlanning(true)}
    >
      Plan a game
    </Button>
  )
  return (
    <div className="grid grid-cols-1 gap-6">
      {games.length === 0 ? (
        <EmptyBox
          title="No matches yet"
          text={
            teams.length < 2
              ? 'You need two teams first. They register, or you add them in Teams.'
              : 'Choose a game and its teams. The website draws who plays whom.'
          }
        >
          {teams.length >= 2 && plan}
        </EmptyBox>
      ) : (
        <>
          <Box title="Now and next" side={plan}>
            {ready.length > 0 ? (
              <ul className={cards}>
                {ready.map((match) => card(match, `${match.game}, match ${numbers.get(match.id)}`))}
              </ul>
            ) : (
              <p className="type-body-md text-muted">Every match that has its teams is played.</p>
            )}
          </Box>
          {games.map(({ game, rounds }) => (
            <Box
              key={game}
              title={game}
              side={
                matches.every((match) => match.game !== game || match.state === 'next') && (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Remove the matches of ${game}`}
                    onClick={() => removal.open(game)}
                  >
                    Remove
                  </Button>
                )
              }
            >
              {rounds.map(({ title, cells }) => (
                <section key={title} className="grid grid-cols-1 gap-3">
                  <h3 className="type-label-lg text-muted">{title}</h3>
                  <ul className={cards}>
                    {cells.map((cell) => {
                      const match = cell?.match && known.get(cell.match.id)
                      return match ? card(match, `Match ${cell.number}`) : null
                    })}
                  </ul>
                </section>
              ))}
            </Box>
          ))}
        </>
      )}
      <PlanGame
        event={event}
        teams={teams}
        games={games.map(({ game }) => game)}
        open={isPlanning}
        onClose={() => setIsPlanning(false)}
      />
      {result.dialog}
      {change.dialog}
      {removal.dialog}
    </div>
  )
}

const cards =
  'grid grid-cols-[repeat(auto-fill,minmax(min(17rem,100%),1fr))] items-start gap-3 tablet:gap-4'

function MatchCard({
  match,
  title,
  onResult,
  onChange,
}: {
  match: StaffMatch
  title: string
  onResult: () => void
  onChange: () => void
}) {
  const { sides, state, at } = match
  const winner = winnerOf(match)
  const names = sides.map((side) => side?.name ?? 'To be decided').join(' against ')
  return (
    <li className="grid min-w-0 grid-cols-1 border border-default">
      <div className="flex min-h-10.5 flex-wrap items-center justify-between gap-x-4 px-4 pt-3 pb-1 type-label-md text-muted">
        <span className="min-w-0 wrap-anywhere">{title}</span>
        {state === 'live' ? (
          <LiveBadge>Live</LiveBadge>
        ) : (
          <span>{state === 'done' ? 'Finished' : at ? formatMoment(at) : 'No time yet'}</span>
        )}
      </div>
      {([1, 2] as const).map((number) => {
        const side = sides[number - 1]
        return (
          <p
            key={number}
            className={cx(
              'flex min-h-12 items-center justify-between gap-4 px-4 py-2 type-label-lg',
              !side && 'text-muted',
            )}
          >
            <span className="flex min-w-0 flex-wrap items-center gap-2 wrap-anywhere">
              {side?.name ?? 'To be decided'}
              {side?.blocked && <Badge tone="danger">Blocked</Badge>}
              {winner === number && (
                <>
                  <Icon name="trophy" size="sm" className="text-accent" />
                  <span className="sr-only">, winner</span>
                </>
              )}
            </span>
            {match[`score${number}`] !== null && (
              <span className="type-heading-sm tabular-nums">{match[`score${number}`]}</span>
            )}
          </p>
        )
      })}
      <div className="flex flex-wrap gap-2 p-4 pt-2 empty:hidden">
        {sides.every(Boolean) && (
          <Button
            variant={state === 'done' ? 'secondary' : 'primary'}
            className="min-w-0 flex-1"
            onClick={onResult}
          >
            {state === 'done' ? 'Correct' : 'Result'}
            <span className="sr-only">, {names}</span>
          </Button>
        )}
        {state === 'next' && (
          <IconButton
            variant="secondary"
            size="lg"
            icon="edit"
            label={`Change time and teams, ${title}, ${names}`}
            onClick={onChange}
          />
        )}
      </div>
    </li>
  )
}
