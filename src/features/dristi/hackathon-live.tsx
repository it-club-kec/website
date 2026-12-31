'use client'

import type { ReactNode } from 'react'
import { Yak } from '@/components/art/yak'
import { LiveBadge } from '@/components/cards/live-badge'
import { ArenaBand } from './arena-band'
import type { HackathonBoard } from './board'
import type { EmptyScores } from './empty-boards'
import { Hours } from './hours'
import { Leaderboard } from './leaderboard'
import { Ago } from './moving-time'
import { rankHackathon } from './ranked'
import { useArena, type ArenaPage } from './use-arena'
import { count } from './words'

export function HackathonLive({
  empty,
  rules,
  forTeams,
  ...page
}: ArenaPage<'hackathon'> & {
  empty: EmptyScores
  rules: ReactNode
  /** What a team has to do, shown while it is on. */
  forTeams?: ReactNode
}) {
  const { board, updatedAt, stage, isOpen, isFull, team } = useArena('hackathon', page)
  const teams = rankHackathon(board)
  const commits = board?.commits ?? 0
  return (
    <>
      <ArenaBand
        event={page.event}
        stage={stage}
        isOpen={isOpen}
        isFull={isFull}
        facts={[
          { number: teams.length, label: teams.length === 1 ? 'team' : 'teams' },
          ...(commits > 0
            ? [{ number: commits, label: commits === 1 ? 'commit' : 'commits' }]
            : []),
        ]}
      />
      {stage === 'on' && forTeams}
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
      {stage === 'over' ? <div className="h-(--kec-layout-section)" /> : rules}
      {board && commits > 0 && <Code board={board} isLive={stage === 'on'} />}
    </>
  )
}

function Code({ board, isLive }: { board: HackathonBoard; isLive: boolean }) {
  return (
    <div className="bg-subtle">
      <div className="page-width grid grid-cols-1 gap-10 section-space desktop:grid-cols-2 desktop:gap-16">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <h2 className="min-w-0 type-heading-xl">
              {isLive ? 'Live from the code' : 'The last commits'}
            </h2>
            {isLive && <LiveBadge>Live</LiveBadge>}
          </div>
          <ul className="pt-1">
            {board.latest.map(({ id, team, message, files, at }) => (
              <li key={id} className="flex items-center gap-4 border-b border-default py-4">
                <span className="grid size-10 shrink-0 place-items-end overflow-clip bg-volt-100 px-1">
                  <Yak pose="happy" />
                </span>
                <div className="min-w-0 flex-1 wrap-anywhere">
                  <p className="type-label-lg">{message || 'No message'}</p>
                  <p className="type-body-sm text-muted">
                    {team}, <Ago at={at} />
                  </p>
                </div>
                {files > 0 && (
                  <p className="shrink-0 type-code text-muted">{count(files, 'file')}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
        <section className="grid grid-cols-1 content-start gap-4">
          <h2 className="type-heading-md">Commits per team</h2>
          <ul className="grid grid-cols-1 gap-4">
            {board.active.map(({ id, name, commits, pushes, hours }) => (
              <li key={id} className="flex items-end justify-between gap-4">
                <div className="min-w-0 wrap-anywhere">
                  <p className="type-label-lg">{name}</p>
                  <p className="text-muted">
                    {count(commits, 'commit')}
                    {board.scoring !== 'commits' && `, ${count(pushes, 'push', 'pushes')}`}
                  </p>
                </div>
                <Hours hours={hours} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  )
}
