import type { Route } from 'next'
import type { ReactNode } from 'react'
import { EmptySection } from '@/components/cards/empty-section'
import { addressesOf, type ArenaEvent } from './arena'
import type { ArenaStage } from './stage'

// Drawn on the server and given to the boards, so the browser loads no code for them.

export type EmptyScores = Record<ArenaStage | 'open', ReactNode>
export type EmptyChallenges = Record<'before' | 'later', ReactNode>

const words = {
  before: 'The board fills up as soon as the event starts.',
  on: 'The board fills up with the first points.',
  over: 'Nobody has points in this event.',
}
const commits = 'The board fills up with the first commits.'
const noScores = (message: string) => (
  <EmptySection kind="scores" heading="h3" message={message} href="/events" />
)

export const emptyScores = (
  event: Pick<ArenaEvent, 'arena' | 'slug' | 'isOwn' | 'isByCommits'>,
): EmptyScores => ({
  open: (
    <EmptySection
      kind="scores"
      heading="h3"
      message={event.isByCommits ? commits : words.on}
      href={addressesOf(event).register}
      button="Register a team"
    />
  ),
  before: noScores(words.before),
  on: noScores(event.isByCommits ? commits : words.on),
  over: noScores(event.isByCommits ? 'No commits arrived during this event.' : words.over),
})

export function emptyChallenges(rules: Route): EmptyChallenges {
  const same = { kind: 'challenges', heading: 'h3', href: rules, button: 'Read the rules' } as const
  return {
    before: <EmptySection {...same} />,
    later: (
      <EmptySection
        {...same}
        title="No challenges are open"
        message="New ones show up here by themselves."
      />
    ),
  }
}
