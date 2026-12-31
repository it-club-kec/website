'use client'

import type { Route } from 'next'
import { Icon } from '@/components/icon'
import { TextLink } from '@/components/link'
import { ArenaBand } from './arena-band'
import { ChallengeGrid } from './challenge-grid'
import type { EmptyChallenges, EmptyScores } from './empty-boards'
import { Leaderboard } from './leaderboard'
import { Ago, TimeLeft } from './moving-time'
import { rankCtf } from './ranked'
import { ScoreChart } from './score-chart'
import { useArena, type ArenaPage } from './use-arena'

export function CtfLive({
  empty,
  locked,
  ...page
}: ArenaPage<'ctf'> & {
  empty: EmptyScores
  locked: EmptyChallenges
}) {
  const { event } = page
  const { now, board, updatedAt, stage, isOpen, isFull, team } = useArena('ctf', page)
  const teams = rankCtf(board)
  const { challenges = [], latest = [], lines = [] } = board ?? {}
  const own = board?.teams.find(({ id }) => id === team?.id)
  const hasChart = lines.some(({ steps }) => steps.length > 0)
  const rules = `/events/${event.slug}` as Route
  return (
    <>
      <ArenaBand
        event={event}
        stage={stage}
        isOpen={isOpen}
        isFull={isFull}
        facts={[
          ...(stage === 'on' ? [{ number: <TimeLeft until={event.endsAt} />, label: 'left' }] : []),
          { number: teams.length, label: teams.length === 1 ? 'team' : 'teams' },
          { number: challenges.length, label: challenges.length === 1 ? 'puzzle' : 'puzzles' },
        ]}
      />
      <Leaderboard
        event={page.event.id}
        empty={empty}
        stage={stage}
        isOpen={isOpen}
        teams={teams}
        team={team}
        updatedAt={updatedAt}
        podium
      />
      {latest.length > 0 && (
        <div className="page-width grid grid-cols-1 gap-8 pt-(--kec-layout-section) desktop:grid-cols-[minmax(0,1fr)_25rem] desktop:gap-6">
          {hasChart && (
            <ScoreChart data={lines} startsAt={event.startsAt} endsAt={event.endsAt} now={now} />
          )}
          <section>
            <h2 className="type-heading-md">Latest flags</h2>
            <ul>
              {latest.slice(0, 4).map(({ id, team: name, challenge, points, at }) => (
                <li key={id} className="flex items-center gap-3 border-b border-default py-4">
                  <Icon name="check-circle" />
                  <div className="min-w-0 flex-1 wrap-anywhere">
                    <p>
                      {name} solved {challenge}, {points} points
                    </p>
                    <p className="type-body-sm text-muted">
                      <Ago at={at} />
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
      <section
        id="challenges"
        className="page-width grid grid-cols-1 gap-8 section-space tablet:gap-10"
      >
        <div className="flex flex-wrap items-center gap-x-6">
          <h2 className="min-w-0 grow basis-40 type-heading-xl">Challenges</h2>
          <TextLink href={rules} prefetch={false}>
            How to play
          </TextLink>
        </div>
        {challenges.length > 0 ? (
          <ChallengeGrid challenges={challenges} solved={own?.solved ?? []} />
        ) : (
          locked[stage === 'before' ? 'before' : 'later']
        )}
      </section>
    </>
  )
}
