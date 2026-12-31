'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { BottomSheet } from '@/components/bottom-sheet'
import { Button } from '@/components/button'
import { Checkbox, ChipGroup, RadioGroup } from '@/components/choice'
import { Dialog } from '@/components/dialog'
import { Field, Select, TextArea } from '@/components/field'
import { FilterChip } from '@/components/filter-chip'
import { Form, SubmitButton } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { Menu } from '@/components/menu'
import { TabPanels } from '@/components/tab-panels'
import { useToast } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'

export const semesters = ['First', 'Second', 'Third', 'Fourth'].map((name) => ({
  value: name.toLowerCase(),
  label: `${name} semester`,
}))

export const interests = ['Code', 'Design', 'Events'].map((label) => ({
  value: label.toLowerCase(),
  label,
}))

type Join = {
  name: string
  email: string
  semester: string
  why: string
  interests: string[]
  level: string
  news: boolean
}

/** Stands in for a server action. An email with "taken" or "down" in it is refused. */
async function pretendToJoin({ name, email }: Join): Promise<ActionResult<string>> {
  await new Promise((resolve) => setTimeout(resolve, 600))
  if (email.includes('taken')) {
    return {
      ok: false,
      problem: 'invalid',
      message: 'Check the marked fields.',
      fields: { email: 'This email is already on the list. Use another one.' },
    }
  }
  if (email.includes('down')) {
    return {
      ok: false,
      problem: 'failed',
      message: 'That did not work. Try again in a minute. Nothing you typed is lost.',
    }
  }
  return { ok: true, data: name }
}

export function JoinForm() {
  const [done, setDone] = useState<string>()
  return (
    <div className="grid max-w-120 gap-6 border border-default bg-surface px-5 py-6 tablet:p-10">
      {done && <Alert tone="success" title={`Welcome, ${done}`} live />}
      <Form
        action={pretendToJoin}
        onDone={setDone}
        submit="Send"
        submitIcon="arrow-forward"
        className="max-w-full"
      >
        <Field
          label="Full name"
          name="name"
          placeholder="As on your college ID"
          autoComplete="name"
          required
        />
        <Field
          label="College email"
          name="email"
          type="email"
          placeholder="name@college.edu"
          autoComplete="email"
          required
        />
        <Select label="Semester" name="semester" options={semesters} required />
        <TextArea
          label="What do you want to work on?"
          name="why"
          placeholder="A sentence is enough"
          minLength={10}
        />
        <ChipGroup label="I like" name="interests" options={interests} required />
        <RadioGroup
          label="How much have you coded?"
          name="level"
          required
          options={[
            { value: 'none', label: 'I am a beginner' },
            { value: 'some', label: 'I have made something' },
          ]}
        />
        <Checkbox label="Email me about new events" name="news" />
        <HumanCheck />
      </Form>
    </div>
  )
}

export function FloatingParts() {
  const say = useToast()
  const [open, setOpen] = useState<'cancel' | 'edit' | 'filter' | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [title, setTitle] = useState('Build your first website')
  const close = () => {
    setDeleting(false)
    setOpen(null)
  }
  return (
    <div className="flex flex-wrap gap-3">
      <Button variant="secondary" size="md" onClick={() => setOpen('cancel')}>
        Open a question
      </Button>
      <Button variant="secondary" size="md" onClick={() => setOpen('edit')}>
        Open a dialog with a field
      </Button>
      <Button variant="secondary" size="md" onClick={() => setOpen('filter')}>
        Open a bottom sheet
      </Button>
      <Button variant="secondary" size="md" onClick={() => say({ message: 'Link copied' })}>
        Show a message
      </Button>
      <Button
        variant="secondary"
        size="md"
        onClick={() =>
          say({
            message: 'Moved to trash for 30 days',
            action: { label: 'Undo', onPress: () => say({ message: 'It is back' }) },
          })
        }
      >
        Show a message with Undo
      </Button>
      <Button
        variant="secondary"
        size="md"
        onClick={() =>
          say({ message: 'Request approved', art: <span className="size-24 bg-accent" /> })
        }
      >
        Show a message with art
      </Button>
      <Menu
        label="Event actions"
        showLabel
        variant="secondary"
        items={[
          { label: 'Edit event', icon: 'edit', onSelect: () => setOpen('edit') },
          { label: 'Copy link', icon: 'link', onSelect: () => say({ message: 'Link copied' }) },
          { label: 'See the page', icon: 'open-in-new', href: '/parts' },
          {
            label: 'Delete event',
            icon: 'delete',
            danger: true,
            onSelect: () => setOpen('cancel'),
          },
        ]}
      />
      <Menu
        label="More"
        items={[
          { label: 'Edit event', icon: 'edit', onSelect: () => setOpen('edit') },
          { label: 'Share', icon: 'share', onSelect: () => say({ message: 'Link copied' }) },
        ]}
      />

      <Dialog
        open={open === 'cancel'}
        onClose={close}
        title="Cancel your registration?"
        actions={
          <>
            <Button variant="secondary" onClick={close}>
              Keep my seat
            </Button>
            <Button variant="danger" onClick={close}>
              Cancel registration
            </Button>
          </>
        }
      >
        Your seat goes to the next person on the waiting list.
      </Dialog>
      <Dialog
        open={open === 'edit'}
        onClose={close}
        title="Rename the event"
        actions={
          <>
            <Button variant="secondary" onClick={() => setDeleting(true)}>
              Delete instead
            </Button>
            <Button onClick={close}>Save</Button>
          </>
        }
      >
        <Field
          label="Title"
          name="title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </Dialog>
      <Dialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="Delete this event?"
        actions={
          <>
            <Button variant="secondary" onClick={() => setDeleting(false)}>
              Keep it
            </Button>
            <Button variant="danger" onClick={close}>
              Delete it
            </Button>
          </>
        }
      >
        It stays in the trash for 30 days.
      </Dialog>
      <BottomSheet open={open === 'filter'} onClose={close} title="Filter events">
        <div>
          <Checkbox label="Workshops" name="workshops" defaultChecked />
          <Checkbox label="Hackathons" name="hackathons" defaultChecked />
          <Checkbox label="Talks" name="talks" />
        </div>
        <Button onClick={close}>Show 6 events</Button>
      </BottomSheet>
    </div>
  )
}

export function Filters() {
  const [chosen, setChosen] = useState('Code')
  return (
    <div className="flex flex-wrap gap-2">
      {['All', 'Events', 'Code'].map((name) => (
        <FilterChip key={name} selected={name === chosen} onClick={() => setChosen(name)}>
          {name}
        </FilterChip>
      ))}
      <FilterChip selected={false} disabled>
        Off
      </FilterChip>
      <FilterChip selected disabled>
        On and off
      </FilterChip>
    </div>
  )
}

export function ClosingAlert() {
  const [shown, setShown] = useState(true)
  return shown ? (
    <Alert tone="success" title="You are registered" onClose={() => setShown(false)}>
      We saved your seat for 24 January.
    </Alert>
  ) : null
}

type Points = { team: number; points: string; reason: string; requestId: string }
const teams = [
  { id: 1, name: 'Null Pointers' },
  { id: 2, name: 'Root Access' },
]

async function pretendToAdd({ points, reason }: Points): Promise<ActionResult<string>> {
  await new Promise((resolve) => setTimeout(resolve, 300))
  if (reason.includes('closed')) {
    return {
      ok: false,
      problem: 'invalid',
      message: 'Check the marked fields.',
      fields: { '': 'Scoring is closed for this event.' },
    }
  }
  return { ok: true, data: points }
}

/** One dialog for every row. The form is inside it, so each row starts with empty fields. */
export function SharedDialog() {
  const say = useToast()
  const [team, setTeam] = useState<(typeof teams)[number] | null>(null)
  const close = () => setTeam(null)
  return (
    <div className="flex flex-wrap gap-3">
      {teams.map((one) => (
        <Button key={one.id} variant="secondary" size="md" onClick={() => setTeam(one)}>
          {`Add points to ${one.name}`}
        </Button>
      ))}
      <Dialog open={team !== null} onClose={close} title={`Points for ${team?.name}`}>
        <Form
          action={pretendToAdd}
          extra={{ team: team?.id }}
          requestId
          onDone={(points) => {
            close()
            say({ message: `${points} points for ${team?.name}` })
          }}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <SubmitButton>Add points</SubmitButton>
            </>
          }
        >
          <Field label="Points" name="points" type="number" required />
          <Field label="Reason" name="reason" required />
        </Form>
      </Dialog>
    </div>
  )
}

export function FormWithTabs() {
  const say = useToast()
  return (
    <Form
      action={async (): Promise<ActionResult<null>> => ({ ok: true, data: null })}
      onDone={() => say({ message: 'Event saved' })}
      actions={<SubmitButton>Save event</SubmitButton>}
      className="max-w-120"
    >
      <TabPanels
        label="Event"
        tabs={[
          { label: 'Text', panel: <Field label="Event title" name="title" /> },
          { label: 'Time', panel: <Field label="Event date" name="day" type="date" required /> },
          { label: 'Place', panel: <Field label="Room" name="room" required /> },
        ]}
      />
    </Form>
  )
}
