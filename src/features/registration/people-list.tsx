'use client'

import { useDeferredValue, useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Button, IconButton } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { SearchField } from '@/components/search-field'
import { Table } from '@/components/table'
import { useToast } from '@/components/toast'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { emailStates, type EmailState, type EventPerson } from './person'
import { removePerson } from './staff-actions'

/** `email` is the worst news of all emails to this person. */
export type ListedPerson = EventPerson & { mail?: EmailState }

const groups = [
  { state: 'seat', title: 'Coming' },
  { state: 'waiting', title: 'Waiting for a seat' },
  { state: 'cancelled', title: 'Cancelled' },
] as const
const shownFirst = 50

const plain = (words: string) => words.normalize('NFKC').toLocaleLowerCase('en')

export function PeopleList({
  event,
  people,
  isOver,
}: {
  event: number
  people: ListedPerson[]
  isOver: boolean
}) {
  const say = useToast()
  const [typed, setTyped] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [asked, setAsked] = useState<ListedPerson | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const next = useRef<{ removed: number; button?: string; heading: string }>(null)
  const words = useDeferredValue(plain(typed).split(/\s+/).filter(Boolean))
  const remove = useAction(removePerson, () => {
    setIsOpen(false)
    say({ message: 'Removed from the list' })
  })

  function cancel() {
    // A removal that runs already goes on, and its row still disappears.
    if (!remove.pending) next.current = null
    setIsOpen(false)
  }
  // The button that opened the question is gone with its row, so the focus needs a new place.
  useEffect(() => {
    const goal = next.current
    const isGone = !people.some(({ id, state }) => id === goal?.removed && state !== 'cancelled')
    if (!goal || isOpen || !isGone) return
    next.current = null
    const now = document.activeElement
    if (now && now !== document.body && !now.closest('dialog')) return
    const find = (id = '') => document.getElementById(id)
    ;(find(goal.button) ?? find(goal.heading) ?? find('people-cancelled'))?.focus()
  }, [people, isOpen])

  const anybodyCame = people.some(({ isHere }) => isHere)
  const line = people.filter(({ state }) => state === 'waiting').map(({ id }) => id)
  const found = people.filter((person) => {
    const text = plain(`${person.name} ${person.email}`)
    return words.every((word) => text.includes(word))
  })
  const status = ({ id, state, isHere }: ListedPerson) => {
    if (state === 'cancelled') return 'Cancelled'
    if (state === 'waiting')
      return line[0] === id ? 'Next in line' : `Place ${line.indexOf(id) + 1}`
    if (isHere) return isOver ? 'Came' : 'Here'
    if (!isOver) return 'Coming'
    // Without a single check-in nobody knows who came.
    return anybodyCame ? 'Did not come' : 'Had a seat'
  }
  const mail = ({ mail }: ListedPerson) =>
    mail && <Badge tone={emailStates[mail].tone}>{emailStates[mail].label}</Badge>

  return (
    <div data-tour="people-list" className="grid min-w-0 grid-cols-1 gap-6">
      <SearchField
        label="Search for a name or email"
        name="search"
        autoComplete="off"
        onValue={setTyped}
        className="tablet:max-w-88"
      />
      <p role="status" className="sr-only">
        {words.length > 0 && `${amount(found.length, 'person', 'people')} found`}
      </p>
      {words.length > 0 && found.length === 0 && (
        <p className="text-muted">Nobody on this list matches.</p>
      )}
      {groups.map(({ state, title }) => {
        const all = found.filter((person) => person.state === state)
        if (all.length === 0) return null
        const rows = showAll ? all : all.slice(0, shownFirst)
        const heading = `${title}, ${amount(all.length, 'person', 'people')}`
        return (
          <section key={state} className="grid min-w-0 grid-cols-1 gap-4">
            <h2 id={`people-${state}`} tabIndex={-1} className="type-heading-sm">
              {heading}
            </h2>
            <Table
              caption={heading}
              rows={rows}
              rowKey={({ id }) => id}
              columns={[
                {
                  label: 'Name',
                  strong: true,
                  cell: (person) => (
                    <div className="wrap-anywhere">
                      {person.name}
                      <span className="block type-body-sm text-muted tablet:hidden">
                        {person.email}
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 type-body-sm tablet:hidden">
                        {status(person)}
                        {person.mail !== 'sent' && mail(person)}
                      </span>
                    </div>
                  ),
                },
                {
                  label: 'Email',
                  wide: true,
                  cell: ({ email }) => <span className="wrap-anywhere">{email}</span>,
                },
                { label: 'Our emails', wide: true, nowrap: true, cell: mail },
                { label: 'Status', align: 'end', wide: true, cell: status },
                ...(state === 'cancelled'
                  ? []
                  : [
                      {
                        label: 'Remove',
                        align: 'end' as const,
                        cell: (person: ListedPerson) => (
                          <IconButton
                            id={`remove-${person.id}`}
                            variant="ghost"
                            size="sm"
                            icon="close"
                            label={`Remove ${person.name}`}
                            onClick={() => {
                              const below = rows[rows.indexOf(person) + 1]
                              next.current = {
                                removed: person.id,
                                button: below && `remove-${below.id}`,
                                heading: `people-${state}`,
                              }
                              setAsked(person)
                              setIsOpen(true)
                            }}
                          />
                        ),
                      },
                    ]),
              ]}
            />
            {rows.length < all.length && (
              <div className="flex flex-wrap items-center gap-4">
                <p className="type-body-sm text-muted">
                  Showing {rows.length} of {all.length}
                </p>
                <Button variant="secondary" size="sm" onClick={() => setShowAll(true)}>
                  Show all
                </Button>
              </div>
            )}
          </section>
        )
      })}
      <Dialog
        open={isOpen}
        onClose={cancel}
        title={`Remove ${asked?.name ?? ''}?`}
        actions={
          <>
            <Button variant="secondary" onClick={cancel}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={remove.pending}
              onClick={() => asked && remove.run({ id: asked.id, event })}
            >
              Remove
            </Button>
          </>
        }
      >
        <p className="text-muted">
          They get no email about this.
          {asked?.state === 'seat' &&
            !isOver &&
            ' If somebody waits, the seat goes to the next person at once, with an email.'}
        </p>
        {remove.message && <Alert tone="danger" title={remove.message} live />}
      </Dialog>
    </div>
  )
}
