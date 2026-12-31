'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { IconButton } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { Form, SubmitButton } from '@/components/form'
import { HiddenValue } from '@/components/hidden-value'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import { byGroup } from './person'
import type { StaffMember } from './staff'
import { orderYear } from './staff-actions'
import { movedBy, type StaffYear } from './team-words'

/** Moves groups, and people inside their group. The page keeps a group together anyway. */
export function OrderEditor({ year, members }: { year: StaffYear; members: StaffMember[] }) {
  const say = useToast()
  const { push } = useRouter()
  const [groups, setGroups] = useState(() => byGroup(members))
  const [moved, setMoved] = useState('')
  const order = groups.flatMap(({ members }) => members.map(({ id }) => id))

  const moveGroup = (from: number, step: 1 | -1) => {
    setGroups(movedBy(groups, from, step))
    setMoved(`${groups[from]?.group} is group ${from + step + 1} of ${groups.length}`)
  }
  const movePerson = (group: number, from: number, step: 1 | -1) => {
    const list = groups[group]?.members ?? []
    setGroups(
      groups.map((one, index) =>
        index === group ? { ...one, members: movedBy(list, from, step) } : one,
      ),
    )
    setMoved(`${list[from]?.name} is number ${from + step + 1} of ${list.length}`)
  }

  return (
    <Form
      action={() => orderYear({ id: year.id, version: year.version, members: order })}
      onDone={() => {
        say({ message: 'Saved' })
        push(`/dashboard/team?year=${year.slug}` as Route)
      }}
    >
      <PageHead title={`Order of ${year.name}`} text="The team page shows people in this order.">
        <SubmitButton size="md">Save</SubmitButton>
      </PageHead>
      <HiddenValue name="order" value={order.join()} />
      <LeaveGuard saved={null} />
      <p role="status" className="sr-only">
        {moved}
      </p>
      {groups.map(({ group, members }, index) => (
        <Box
          key={group}
          title={group}
          side={
            groups.length > 1 && (
              <Arrows
                name={`the group ${group}`}
                isFirst={index === 0}
                isLast={index === groups.length - 1}
                onMove={(step) => moveGroup(index, step)}
              />
            )
          }
        >
          <ol className="grid grid-cols-1">
            {members.map(({ id, name, title }, place) => (
              <li
                key={id}
                className="flex flex-wrap items-center justify-between gap-2 border-t border-default py-2"
              >
                <span className="min-w-0 flex-[1_1_8rem] wrap-anywhere">
                  <span className="block type-label-lg">{name}</span>
                  <span className="block type-body-sm text-muted">{title}</span>
                </span>
                {members.length > 1 && (
                  <Arrows
                    name={name}
                    isFirst={place === 0}
                    isLast={place === members.length - 1}
                    onMove={(step) => movePerson(index, place, step)}
                  />
                )}
              </li>
            ))}
          </ol>
        </Box>
      ))}
    </Form>
  )
}

/** At the edge the button stays there and does nothing, so the focus never gets lost. */
function Arrows({
  name,
  isFirst,
  isLast,
  onMove,
}: {
  name: string
  isFirst: boolean
  isLast: boolean
  onMove: (step: 1 | -1) => void
}) {
  const arrow = (step: 1 | -1, atEdge: boolean) => (
    <IconButton
      variant="ghost"
      size="md"
      icon={step === 1 ? 'arrow-downward' : 'arrow-upward'}
      label={`Move ${name} ${step === 1 ? 'down' : 'up'}`}
      aria-disabled={atEdge}
      onClick={() => !atEdge && onMove(step)}
      className="aria-disabled:opacity-40"
    />
  )
  return (
    <span className="flex gap-1">
      {arrow(-1, isFirst)}
      {arrow(1, isLast)}
    </span>
  )
}
