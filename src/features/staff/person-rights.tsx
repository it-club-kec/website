'use client'

import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { everyRight, mustHaveApp, roleRights, type Right } from '@/lib/auth/rights'
import { AccountDialog, type Step } from './account-dialog'
import type { StaffPerson } from './people'
import { choiceOf, placeOf, RoleChoice, type Viewer } from './role-choice'

const words: Record<Right, string> = {
  write: 'Write guides and articles',
  publish: 'Read drafts, leave notes and publish',
  events: 'Events, check-in, photos and feedback (personal data)',
  scores: 'Dristi teams, challenges and scores (personal data)',
  pages: 'Team page, pages, links and notices',
  inbox: 'Inbox and join requests (personal data)',
  certificates: 'Certificates: lists, tests and sending (personal data)',
  contacts: 'Contact list and invitations (personal data)',
}

/** Role, rights and account of somebody else. Every button asks for the password in a dialog. */
export function PersonRights({
  viewer,
  person,
  seen,
}: {
  viewer: Viewer
  person: StaffPerson
  seen: string
}) {
  const [choice, setChoice] = useState(choiceOf(person))
  const [ticks, setTicks] = useState(person.rights)
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<{ step: Step; round: number }>()
  // What was not saved goes when the account changes. A key would close the dialog and lose the focus.
  const saved = [choiceOf(person), person.status, ...person.rights].join()
  const [shown, setShown] = useState(saved)
  if (shown !== saved) {
    setShown(saved)
    setChoice(choiceOf(person))
    setTicks(person.rights)
  }

  // The button is gone after a reset, and the focus with it.
  const boxes = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open || asked?.step !== 'reset' || person.hasApp) return
    const title = boxes.current?.querySelector<HTMLElement>('#account h2')
    if (!title) return
    title.tabIndex = -1
    title.focus()
  }, [open, asked, person.hasApp])

  const ask = (step: Step) => {
    setAsked({ step, round: (asked?.round ?? 0) + 1 })
    setOpen(true)
  }

  const place = placeOf(choice)
  const isOn = person.status === 'active'
  const canGive = (right: Right) => viewer.rights.includes(right) || person.rights.includes(right)
  const ticksOf = (value: string) => roleRights[placeOf(value).role].filter(canGive)

  return (
    <div ref={boxes} className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[14fr_9fr]">
      {isOn && (
        <>
          <Box
            title="Role"
            data-tour="person-role"
            className="desktop:col-start-2 desktop:row-span-2 desktop:row-start-1"
          >
            <RoleChoice
              label="Choose one"
              viewer={viewer}
              value={choice}
              onChange={(value) => {
                setChoice(value)
                setTicks(ticksOf(value))
              }}
            />
          </Box>
          <Box
            title="What this person can do"
            data-tour="person-ticks"
            className="desktop:col-start-1 desktop:row-start-1"
          >
            <fieldset className="min-w-0">
              <legend className="type-body-sm text-muted">
                {place.role === 'super_admin'
                  ? 'A super admin can always do everything.'
                  : 'The role ticks these for you. Change single ones if you need to.'}
              </legend>
              {everyRight.map((right) => (
                <Checkbox
                  key={right}
                  name={right}
                  label={words[right]}
                  checked={ticks.includes(right)}
                  disabled={place.role === 'super_admin' || !canGive(right)}
                  onChange={({ target }) =>
                    setTicks(
                      target.checked ? [...ticks, right] : ticks.filter((one) => one !== right),
                    )
                  }
                />
              ))}
            </fieldset>
            <p className="type-body-sm text-muted">
              Personal data needs the authenticator app at every login.
            </p>
            <p className="type-body-sm text-muted">
              No tick gives these, only admins have them: accounts and roles, signatures, approving
              and downloading certificates, changing the email of a finished one, sending them from
              the club’s mailbox, the switches of the site, and Activity.
            </p>
            {!person.hasApp && mustHaveApp(place.role, ticks) && (
              <Alert tone="warning" title={`${person.name} has no authenticator app yet`} live>
                Personal data needs it. Ask them to set it up in their Settings first, then give
                this right.
              </Alert>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="md" onClick={() => ask('role')}>
                Save
              </Button>
              <Button size="md" variant="secondary" onClick={() => setTicks(ticksOf(choice))}>
                Back to what the role ticks
              </Button>
            </div>
          </Box>
        </>
      )}
      <Box id="account" data-tour="person-account" title="Account" className="desktop:col-start-1">
        <p className="type-body-sm text-muted">
          {seen} {person.hasApp ? 'Uses an authenticator app.' : 'Has no authenticator app.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {isOn && person.hasApp && (
            <Button size="md" variant="secondary" onClick={() => ask('reset')}>
              Reset second step
            </Button>
          )}
          <Button size="md" variant="secondary" onClick={() => ask(isOn ? 'off' : 'on')}>
            {isOn ? 'Switch off account' : 'Switch on account'}
          </Button>
        </div>
      </Box>
      {asked && (
        <AccountDialog
          key={asked.round}
          step={asked.step}
          person={person}
          viewer={viewer}
          chosen={{ ...place, rights: ticks }}
          open={open}
          onClose={() => setOpen(false)}
        />
      )}
    </div>
  )
}
