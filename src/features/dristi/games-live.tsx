'use client'

import { useState, type ReactNode } from 'react'
import { FilterChip } from '@/components/filter-chip'
import { ArenaBand } from './arena-band'
import { brackets } from './bracket'
import { BracketView } from './bracket-view'
import type { EmptyScores } from './empty-boards'
import { Leaderboard } from './leaderboard'
import { rankGames } from './rank-games'
import { useArena, type ArenaPage } from './use-arena'

export function GamesLive({
  empty,
  rules,
  ...page
}: ArenaPage<'games'> & {
  empty: EmptyScores
  rules: ReactNode
}) {
  const { now, board, updatedAt, stage, isOpen, isFull, team } = useArena('games', page)
  const [chosen, setChosen] = useState<string>()
  const teams = rankGames(board)
  // Somebody can start a match by hand, but nothing is live before the games are.
  const matches = (board?.matches ?? []).map((match) =>
    stage === 'before' && match.state === 'live' ? { ...match, state: 'next' as const } : match,
  )
  const trees = brackets(matches)
  const games = trees.map(({ game }) => game)
  // A game can disappear from the board while its filter is on.
  const game = chosen && games.includes(chosen) ? chosen : undefined
  const left = matches.filter(({ state }) => state !== 'done').length
  return (
    <>
      <ArenaBand
        event={page.event}
        stage={stage}
        isOpen={isOpen}
        isFull={isFull}
        facts={[
          { number: teams.length, label: teams.length === 1 ? 'team' : 'teams' },
          ...(games.length > 0
            ? [
                { number: games.length, label: games.length === 1 ? 'game' : 'games' },
                { number: left, label: left === 1 ? 'match left' : 'matches left' },
              ]
            : []),
        ]}
      />
      <Leaderboard
        event={page.event.id}
        empty={empty}
        stage={stage}
        isOpen={isOpen}
        teams={teams}
        shown={game ? rankGames(board, game) : teams}
        team={team}
        updatedAt={updatedAt}
      >
        {games.length > 1 && (
          <div role="group" aria-label="Games" className="flex flex-wrap gap-2">
            <FilterChip selected={!game} onClick={() => setChosen(undefined)}>
              All games
            </FilterChip>
            {games.map((name) => (
              <FilterChip key={name} selected={name === game} onClick={() => setChosen(name)}>
                {name}
              </FilterChip>
            ))}
          </div>
        )}
      </Leaderboard>
      {trees
        .filter((tree) => !game || tree.game === game)
        .map((tree) => (
          <section
            key={tree.game}
            className="page-width grid grid-cols-1 gap-6 pt-(--kec-layout-section)"
          >
            <h2 className="type-heading-xl wrap-anywhere">{tree.game} bracket</h2>
            <BracketView bracket={tree} now={now} />
          </section>
        ))}
      {stage === 'over' ? <div className="h-(--kec-layout-section)" /> : rules}
    </>
  )
}
