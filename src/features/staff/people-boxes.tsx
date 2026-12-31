'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { YakPortrait } from '@/components/art/yak-portrait'
import { Avatar } from '@/components/avatar'
import { Button } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { amount } from '@/lib/time'
import { AccountDialog, type Step } from './account-dialog'
import type { StaffPerson } from './people'
import type { Viewer } from './role-choice'

const wishes = { writer: 'wants to write', maintainer: 'wants to run events and scores' }

/** The dialog stays on the page, so it can close smoothly. */
export function PeopleBoxes({
  asking,
  moreAsking,
  accounts,
  viewer,
}: {
  asking: StaffPerson[]
  /** How many wait behind the ones that are listed. */
  moreAsking: number
  accounts: ReactNode
  viewer: Viewer
}) {
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<{ step: Step; person: StaffPerson; round: number }>()
  const boxes = useRef<HTMLDivElement>(null)
  const place = useRef(-1)
  const ask = (step: Step, person: StaffPerson) => {
    place.current = asking.indexOf(person)
    setAsked({ step, person, round: (asked?.round ?? 0) + 1 })
    setOpen(true)
  }

  // After an answer the row is gone, and the focus with it. The next row takes it, or the first title.
  useEffect(() => {
    if (open || place.current < 0) return
    if (asking.some(({ userId }) => userId === asked?.person.userId)) return
    const rows = boxes.current?.querySelectorAll<HTMLElement>('[data-asking] button:first-child')
    const title = boxes.current?.querySelector('h2')
    if (title) title.tabIndex = -1
    const next = rows?.[Math.min(place.current, rows.length - 1)] ?? title
    next?.focus()
    place.current = -1
  }, [open, asking, asked])

  return (
    <div ref={boxes} className="grid grid-cols-1 gap-6">
      {asking.length > 0 && (
        <Box title="Asking for access" data-tour="people-asking">
          <ul data-asking className="grid grid-cols-1 gap-4">
            {asking.map((person) => (
              <li key={person.userId} className="flex flex-wrap items-center gap-4 py-1">
                <Avatar art={<YakPortrait tone="volt" />} />
                <div className="min-w-0 flex-1 basis-40 wrap-anywhere">
                  <p className="type-label-lg">{person.name}</p>
                  <p className="type-body-md">{person.askedFor && wishes[person.askedFor]}</p>
                  <p className="type-body-sm text-muted">{person.email}</p>
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  <Button
                    variant="ghost"
                    size="md"
                    aria-label={`Decline ${person.name}`}
                    onClick={() => ask('decline', person)}
                  >
                    Decline
                  </Button>
                  <Button
                    size="md"
                    aria-label={`Approve ${person.name}`}
                    onClick={() => ask('approve', person)}
                  >
                    Approve
                  </Button>
                </div>
              </li>
            ))}
          </ul>
          {moreAsking > 0 && (
            <p className="type-body-sm text-muted">
              {amount(moreAsking, 'more person asks', 'more people ask')}. They show up here when
              these are answered.
            </p>
          )}
        </Box>
      )}
      <Box title="Accounts" data-tour="people-accounts">
        {accounts}
      </Box>
      {asked && (
        <AccountDialog
          key={asked.round}
          step={asked.step}
          person={asked.person}
          viewer={viewer}
          open={open}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}
