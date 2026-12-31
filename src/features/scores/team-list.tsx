'use client'

import { useRef, useState } from 'react'
import { Yak } from '@/components/art/yak'
import { Badge } from '@/components/badge'
import { Button, IconButton } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { StateMessage } from '@/components/layout/state-message'
import { TextLink } from '@/components/link'
import { SearchField } from '@/components/search-field'
import { amount } from '@/lib/time'
import { AddTeam } from './add-team'
import { arenaPage } from './addresses'
import { CodePanel, type NewCode } from './code-panel'
import { usePoints } from './points-dialog'
import type { StaffTeam } from './teams'

const plain = (text: string) => text.toLocaleLowerCase('en').replace(/\s+/g, ' ').trim()

export function TeamList({
  event,
  teamSize,
  teams,
  isByCommits,
}: {
  event: number
  teamSize: number
  teams: StaffTeam[]
  isByCommits: boolean
}) {
  const [asked, setAsked] = useState('')
  const [isAdding, setIsAdding] = useState(false)
  const [made, setMade] = useState<NewCode | null>(null)
  const addButton = useRef<HTMLButtonElement>(null)
  const points = usePoints()
  const found = teams.filter(({ name }) => plain(name).includes(plain(asked)))

  const add = (size: 'md' | 'lg') => (
    <Button
      ref={addButton}
      size={size}
      variant={size === 'lg' ? 'primary' : 'secondary'}
      onClick={() => setIsAdding(true)}
    >
      Add a team
    </Button>
  )
  return (
    <div className="grid grid-cols-1 gap-6">
      {made && (
        <CodePanel key={made.code} made={made} opener={addButton} onDone={() => setMade(null)} />
      )}
      {teams.length === 0 ? (
        <EmptyBox
          title="No teams yet"
          text="Teams show up here when they register. You can add one too."
        >
          {add('lg')}
        </EmptyBox>
      ) : (
        <Box
          title="Teams"
          side={
            <div className="flex flex-wrap items-center gap-4">
              <Badge>{teams.length}</Badge>
              {add('md')}
            </div>
          }
        >
          <SearchField label="Search a team" name="team" autoComplete="off" onValue={setAsked} />
          <p role="status" className="sr-only">
            {asked && `${amount(found.length, 'team')} found`}
          </p>
          {found.length > 0 ? (
            <ul aria-label="Teams">
              {found.map((team) => (
                <TeamRow
                  key={team.id}
                  team={team}
                  event={event}
                  ask={isByCommits ? undefined : points.ask}
                />
              ))}
            </ul>
          ) : (
            <StateMessage
              heading="h3"
              title="No team with this name"
              text="Look at the letters again, or search for a part of the name."
              art={<Yak pose="search" />}
            />
          )}
        </Box>
      )}
      {points.dialog}
      <AddTeam
        event={event}
        teamSize={teamSize}
        open={isAdding}
        onClose={() => setIsAdding(false)}
        onAdded={(code) => {
          setIsAdding(false)
          setMade(code)
        }}
      />
    </div>
  )
}

function TeamRow({
  team,
  event,
  ask,
}: {
  team: StaffTeam
  event: number
  /** Without it nobody gives points by hand, because commits count. */
  ask?: ReturnType<typeof usePoints>['ask']
}) {
  const { id, name, people, blocked, points } = team
  return (
    <li className="flex min-h-14 flex-wrap items-center gap-x-4 gap-y-2 border-b border-default py-2">
      <div className="min-w-0 flex-1 basis-28 wrap-anywhere">
        <TextLink look="inline" href={arenaPage(event, 'teams', id)} className="type-label-lg">
          {name}
        </TextLink>
        <p className="type-body-sm text-muted">{amount(people, 'person', 'people')}</p>
      </div>
      {blocked ? (
        <Badge tone="danger">Blocked</Badge>
      ) : !ask ? (
        <span className="type-heading-sm tabular-nums">{amount(points, 'commit')}</span>
      ) : (
        <div className="flex max-w-full flex-wrap items-center gap-1">
          <IconButton
            variant="secondary"
            size="lg"
            icon="remove"
            label={`Take points from ${name}`}
            onClick={() => ask({ team, way: 'take' })}
          />
          <span className="min-w-16 text-center type-heading-sm tabular-nums">
            {points}
            <span className="sr-only"> points</span>
          </span>
          <IconButton
            variant="secondary"
            size="lg"
            icon="add"
            label={`Give points to ${name}`}
            onClick={() => ask({ team, way: 'give' })}
          />
        </div>
      )}
    </li>
  )
}
