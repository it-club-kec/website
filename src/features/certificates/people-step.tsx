'use client'

import { useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Button, ButtonLink } from '@/components/button'
import { Checkbox, ChipGroup } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { SearchField } from '@/components/search-field'
import { Table } from '@/components/table'
import { useToast } from '@/components/toast'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { addCheckedIn, addNames, correctPerson, leaveOut } from './actions'
import { groupPart, pictureAddress } from './addresses'
import type { Person } from './group'
import { PaperPicture } from './paper-picture'
import { UploadNames } from './upload-names'

const atOnce = 25
const count = (number: number) => amount(number, 'person', 'people')
type Source = 'came' | 'file' | 'one'

export function PeopleStep({
  group,
  hasEvent,
  people,
}: {
  group: number
  hasEvent: boolean
  people: Person[]
}) {
  const [source, setSource] = useState<Source>(hasEvent ? 'came' : 'file')
  const [open, setOpen] = useState<Person | null>(null)
  const [words, setWords] = useState('')
  const [shown, setShown] = useState(atOnce)
  const heading = useRef<HTMLHeadingElement>(null)

  const wanted = words.toLowerCase().split(/\s+/).filter(Boolean)
  // Whoever needs a correction comes first.
  const sorted = [...people].sort((a, b) => b.missing.length - a.missing.length)
  const found = sorted.filter(({ name, email, number }) => {
    const text = `${name} ${email ?? ''} ${number}`.toLowerCase()
    return wanted.every((word) => text.includes(word))
  })
  const missing = people.filter(({ email }) => !email).length
  const unprinted = people.filter(({ missing: letters }) => letters.length)

  return (
    <>
      <Box title="Where the names come from" data-tour="certificate-names">
        <ChipGroup
          label="Where the names come from"
          name="source"
          single
          defaultValue={source}
          options={[
            ...(hasEvent ? [{ value: 'came', label: 'People who came' }] : []),
            { value: 'file', label: 'Upload a list' },
            { value: 'one', label: 'Type one name' },
          ]}
          onChange={(value) => setSource(value as Source)}
          className="[&_legend]:sr-only"
        />
        {source === 'came' && <Came group={group} />}
        {source === 'file' && <UploadNames group={group} there={people} />}
        {source === 'one' && <OneName group={group} />}
      </Box>
      <section data-tour="certificate-people" className="grid grid-cols-1 gap-4">
        <h2 ref={heading} tabIndex={-1} className="type-heading-sm outline-none">
          {people.length ? count(people.length) : 'Nobody yet'}
        </h2>
        {unprinted.length > 0 && (
          <Alert
            tone="danger"
            title={
              amount(unprinted.length, 'name has letters', 'names have letters') +
              ' we cannot print'
            }
          >
            Ask how the name is written in Latin or Nepali letters, and correct it. Until then
            nobody in this group gets a certificate.
          </Alert>
        )}
        {missing > 0 && (
          <Alert tone="warning" title={amount(missing, 'email is missing', 'emails are missing')}>
            Add it, or leave that person out. The others can still get theirs.
          </Alert>
        )}
        {people.length > atOnce && (
          <SearchField
            name="search"
            label="Name, email or ID"
            onValue={setWords}
            className="w-full max-w-80"
          />
        )}
        {people.length > 0 && (
          <Table
            caption="People in this group"
            columns={[
              { label: 'Certificate ID', cell: ({ number }) => number, nowrap: true, wide: true },
              { label: 'Name', cell: ({ name }) => name, strong: true },
              { label: 'Email', cell: ({ email }) => email ?? 'No email' },
              {
                label: 'Ready',
                align: 'end',
                cell: (person) => (
                  <Button variant="ghost" size="sm" onClick={() => setOpen(person)}>
                    {person.missing.length ? 'Fix the name' : person.email ? 'Look' : 'Add email'}
                    <span className="sr-only">
                      {person.missing.length
                        ? ' of'
                        : person.email
                          ? ' at the certificate of'
                          : ' for'}{' '}
                      {person.name}
                    </span>
                  </Button>
                ),
              },
            ]}
            rows={found.slice(0, shown)}
            rowKey={({ id }) => id}
          />
        )}
        {people.length > atOnce && (
          <div className="flex flex-wrap items-center gap-4">
            <p role="status" className="type-body-sm text-muted">
              {found.length
                ? `Showing ${Math.min(shown, found.length)} of ${found.length}`
                : 'Nobody in this group matches.'}
            </p>
            {found.length > shown && (
              <Button variant="secondary" size="md" onClick={() => setShown(found.length)}>
                Show all
              </Button>
            )}
          </div>
        )}
      </section>
      <div className="flex flex-col-reverse gap-3 tablet:flex-row">
        <ButtonLink href={groupPart(group, 'details')} variant="secondary">
          Back
        </ButtonLink>
        {people.length && !unprinted.length ? (
          <ButtonLink href={groupPart(group, 'check')}>Next: check and send</ButtonLink>
        ) : (
          <Button disabled>Next: check and send</Button>
        )}
      </div>
      <OnePerson
        group={group}
        person={open}
        onClose={() => setOpen(null)}
        onLeftOut={() => heading.current?.focus()}
      />
    </>
  )
}

function Came({ group }: { group: number }) {
  const say = useToast()
  const [all, setAll] = useState(false)
  const { run, pending, message } = useAction(addCheckedIn, ({ added }) =>
    say({ message: added ? `${count(added)} added` : 'There is nobody new' }),
  )
  return (
    <>
      <p className="text-muted">
        Everybody who was checked in at the door. The names come from their registration.
      </p>
      <Checkbox
        name="all"
        label="Also people who have a seat but were not checked in"
        checked={all}
        onChange={({ target }) => setAll(target.checked)}
      />
      {message && <Alert tone="danger" title={message} live />}
      <Button
        size="md"
        loading={pending}
        onClick={() => run({ group, all })}
        className="justify-self-start"
      >
        {all ? 'Add everybody with a seat' : 'Add everybody who came'}
      </Button>
    </>
  )
}

function OneName({ group }: { group: number }) {
  const say = useToast()
  const [round, setRound] = useState(0)
  return (
    <Form
      key={round}
      requestId
      action={({ name, email, requestId }: { name: string; email: string; requestId: string }) =>
        addNames({ group, requestId, people: [{ name, email }] }).then((answer) =>
          answer.ok || !answer.fields
            ? answer
            : { ...answer, fields: { name: '', ...withoutPath(answer.fields) } },
        )
      }
      onDone={({ added }) => {
        say({ message: added ? 'Added' : 'This person is in the group already' })
        setRound(round + 1)
      }}
      className="gap-4"
    >
      <div className="grid grid-cols-1 items-start gap-4 tablet:grid-cols-2">
        <Field label="Name" name="name" maxLength={80} required autoFocus={round > 0} />
        <Field
          label="Email"
          name="email"
          type="email"
          hint="Without one, you download the certificate and hand it over."
        />
      </div>
      <SubmitButton size="md" className="justify-self-start">
        Add this person
      </SubmitButton>
    </Form>
  )
}

/** "people.0.name" is the field "name" here. */
const withoutPath = (fields: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(fields).map(([path, words]) => [path.replace(/^.*\./, ''), words]),
  )

function OnePerson({
  group,
  person,
  onClose,
  onLeftOut,
}: {
  group: number
  person: Person | null
  onClose: () => void
  onLeftOut: () => void
}) {
  const say = useToast()
  const out = useAction(leaveOut, () => {
    onClose()
    onLeftOut()
    say({ message: 'Left out' })
  })
  return (
    <Dialog open={person !== null} onClose={onClose} title={person?.number ?? ''}>
      {person && (
        <Form
          extra={{ group, id: person.id }}
          action={correctPerson}
          onDone={() => {
            onClose()
            say({ message: 'Saved' })
          }}
          actions={
            <>
              <Button
                variant="ghost"
                loading={out.pending}
                onClick={() => out.run({ group, id: person.id })}
              >
                Leave out
              </Button>
              <SubmitButton>Save</SubmitButton>
            </>
          }
          className="gap-4"
        >
          <PaperPicture
            src={pictureAddress({ group, person: person.id })}
            alt={`The certificate of ${person.name}`}
          />
          <Field label="Name" name="name" defaultValue={person.name} maxLength={80} required />
          <Field label="Email" name="email" type="email" defaultValue={person.email ?? ''} />
          {out.message && <Alert tone="danger" title={out.message} live />}
        </Form>
      )}
    </Dialog>
  )
}
