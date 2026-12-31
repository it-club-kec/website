'use client'

import { useMemo, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Field, Select, TextArea } from '@/components/field'
import { FileUpload } from '@/components/file-upload'
import { Table } from '@/components/table'
import { useToast } from '@/components/toast'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { addNames } from './actions'
import {
  checkNames,
  type Columns,
  emailProblemOf,
  guessColumns,
  type Listed,
  mostNames,
  nameProblemOf,
  readFile,
  readTable,
  type Table as Cells,
} from './names'

const atOnce = 10
const people = (count: number) => amount(count, 'person', 'people')

type Read = { source: string; table: Cells; columns: Columns }

/** Reads a list here in the browser. Nothing leaves it before somebody presses "Add". */
export function UploadNames({
  group,
  there,
}: {
  group: number
  there: { name: string; email: string | null }[]
}) {
  const [read, setRead] = useState<Read | null>(null)
  const [problem, setProblem] = useState('')
  const [pasted, setPasted] = useState('')
  const [round, setRound] = useState(0)

  function take(text: string, source: string) {
    const table = readTable(text)
    if (!table.length) {
      setRead(null)
      return setProblem('We found no names in it.')
    }
    setProblem('')
    setRead({ source, table, columns: guessColumns(table) })
  }

  async function choose(file: File | null) {
    setRead(null)
    setProblem('')
    if (!file) return
    const found = readFile(new Uint8Array(await file.arrayBuffer()))
    if ('problem' in found) setProblem(found.problem)
    else take(found.text, file.name)
  }

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-1 gap-4">
        <FileUpload
          key={round}
          name="file"
          label="Choose a CSV file, or drop it here"
          hint="One line for each person, with a name and an email. At most 2 MB."
          accept=".csv,.tsv,.txt,.xlsx,.xls"
          maxMegabytes={2}
          onFile={(file) => void choose(file)}
        />
        <TextArea
          name="rows"
          label="Or copy the rows from Excel or Google Sheets and paste them here"
          rows={3}
          value={pasted}
          onChange={(event) => {
            setPasted(event.target.value)
            if (event.target.value.trim()) take(event.target.value, 'pasted')
            else setRead(null)
          }}
        />
      </div>
      {problem && <Alert tone="danger" title={problem} live />}
      {read && (
        <Look
          key={`${read.source}\n${read.table.length}\n${read.table[0]?.join()}\n${read.table.at(-1)?.join()}`}
          group={group}
          there={there}
          read={read}
          onAdded={() => {
            setRead(null)
            setPasted('')
            setRound(round + 1)
          }}
        />
      )}
    </div>
  )
}

/** First the right columns, then the lines that need a look, then everybody at once. */
function Look({
  group,
  there,
  read: { table, columns: guessed },
  onAdded,
}: {
  group: number
  there: { name: string; email: string | null }[]
  read: Read
  onAdded: () => void
}) {
  const say = useToast()
  const [columns, setColumns] = useState(guessed)
  /** What somebody typed for a line, or null when they left it out. */
  const [changes, setChanges] = useState(new Map<number, { name: string; email: string } | null>())
  const [shown, setShown] = useState(atOnce)
  const heading = useRef<HTMLHeadingElement>(null)
  const request = useRef<{ id: string; body: string }>(null)
  const { run, pending, message } = useAction(addNames, ({ added }) => {
    say({ message: added ? `${people(added)} added` : 'They were in the group already' })
    onAdded()
  })

  const found = useMemo(() => checkNames(table, columns, there), [table, columns, there])
  const listed = found.people.flatMap((person): Listed[] => {
    const change = changes.get(person.line)
    if (change === null) return []
    if (!change) return [person]
    const nameProblem = nameProblemOf(change.name)
    const emailProblem = emailProblemOf(change.email.trim())
    return [
      {
        line: person.line,
        ...change,
        ...(nameProblem && { nameProblem }),
        ...(emailProblem && { emailProblem }),
      },
    ]
  })
  const isWrong = ({ nameProblem, emailProblem }: Listed) => Boolean(nameProblem ?? emailProblem)
  // A line stays in place after it was corrected, so nobody loses it while typing.
  const toFix = found.people.filter(
    (person) => changes.get(person.line) !== null && (isWrong(person) || changes.has(person.line)),
  )
  const wrong = listed.filter(isWrong).length
  const noEmail = listed.filter(({ email }) => !email).length
  const notes = found.people.filter(({ note }) => note)

  const names = table[0]?.map((cell, at) =>
    columns.hasHeading && cell ? cell : `Column ${at + 1}, like “${table[0]?.[at] ?? ''}”`,
  )
  const options = (names ?? []).map((label, at) => ({ value: String(at), label }))
  const both = guessed.name.length === 2 ? guessed.name : null
  const nameOptions = both
    ? [{ value: both.join(), label: both.map((at) => names?.[at]).join(' and ') }, ...options]
    : options
  const setColumn = (next: Partial<Columns>) => {
    setColumns({ ...columns, ...next })
    setChanges(new Map())
  }
  const change = (line: number, next: { name: string; email: string } | null) =>
    setChanges(new Map(changes).set(line, next))

  function add() {
    const list = listed.map(({ name, email }) => ({ name, email: email.trim() }))
    const body = JSON.stringify(list)
    // The same list twice counts once, also when the first answer got lost.
    if (request.current?.body !== body) request.current = { id: crypto.randomUUID(), body }
    run({ group, requestId: request.current.id, people: list })
  }

  const facts = [
    found.doubles > 0 &&
      `${people(found.doubles)} ${found.doubles === 1 ? 'was' : 'were'} in the list twice, so we kept the first.`,
    found.already > 0 &&
      `${people(found.already)} ${found.already === 1 ? 'is' : 'are'} in this group already.`,
    noEmail > 0 &&
      `${people(noEmail)} ${noEmail === 1 ? 'has' : 'have'} no email. You can download their certificate.`,
    ...notes.slice(0, 3).map(({ name, note }) => `${name}: ${note}`),
  ].filter((fact) => typeof fact === 'string')

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
        <Select
          name="names"
          label="Names are in"
          options={nameOptions}
          value={columns.name.join()}
          onChange={({ target }) =>
            setColumn({ name: target.value ? target.value.split(',').map(Number) : [] })
          }
        />
        <Select
          name="emails"
          label="Emails are in"
          options={options}
          placeholder="There are no emails"
          value={columns.email === null ? '' : String(columns.email)}
          onChange={({ target }) =>
            setColumn({ email: target.value ? Number(target.value) : null })
          }
        />
      </div>
      <div className="grid grid-cols-1 gap-4">
        <h3 ref={heading} tabIndex={-1} className="type-heading-sm outline-none">
          We found {people(listed.length)}
        </h3>
        <Table
          caption="The first lines of your list"
          columns={[
            { label: 'Name', cell: ({ name }) => name || 'Missing', strong: true },
            { label: 'Email', cell: ({ email }) => email || 'No email' },
          ]}
          rows={listed.slice(0, 5)}
          rowKey={({ line }) => line}
        />
        {listed.length > 5 && (
          <p className="type-body-sm text-muted">Showing 5 of {listed.length}</p>
        )}
        {facts.length > 0 && (
          <Alert title="Good to know">
            <ul>
              {facts.map((fact) => (
                <li key={fact}>{fact}</li>
              ))}
            </ul>
          </Alert>
        )}
      </div>
      {toFix.length > 0 && (
        <section aria-label="Rows that need a look" className="grid grid-cols-1 gap-4">
          <Alert
            tone={wrong ? 'warning' : 'success'}
            title={
              wrong ? `${amount(wrong, 'row needs', 'rows need')} a look` : 'Every row is right now'
            }
          >
            {wrong > 0 && 'Correct them here, or leave them out.'}
          </Alert>
          <ul className="grid grid-cols-1 gap-6">
            {toFix.slice(0, shown).map((person) => {
              const { line } = person
              const { name, email } = changes.get(line) ?? person
              return (
                <li
                  key={line}
                  className="grid grid-cols-1 items-start gap-4 border-b border-default pb-6 tablet:grid-cols-[1fr_1fr_auto]"
                >
                  <Field
                    name={`name.${line}`}
                    label={`Name in row ${line}`}
                    value={name}
                    error={nameProblemOf(name)}
                    onChange={({ target }) => change(line, { name: target.value, email })}
                  />
                  <Field
                    name={`email.${line}`}
                    label={`Email in row ${line}`}
                    value={email}
                    error={emailProblemOf(email.trim())}
                    inputMode="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    onChange={({ target }) => change(line, { name, email: target.value })}
                  />
                  <Button
                    variant="ghost"
                    className="justify-self-start tablet:mt-7"
                    onClick={() => {
                      change(line, null)
                      heading.current?.focus()
                    }}
                  >
                    Leave out<span className="sr-only"> row {line}</span>
                  </Button>
                </li>
              )
            })}
          </ul>
          {toFix.length > shown && (
            <Button
              variant="secondary"
              size="md"
              className="justify-self-start"
              onClick={() => setShown(shown + atOnce)}
            >
              Show more, {toFix.length - shown} left
            </Button>
          )}
        </section>
      )}
      {message && <Alert tone="danger" title={message} live />}
      {listed.length > mostNames && (
        <Alert tone="danger" title={`One group holds at most ${mostNames} people`} />
      )}
      <Button
        className="justify-self-start"
        disabled={!listed.length || wrong > 0 || listed.length > mostNames}
        loading={pending}
        onClick={add}
      >
        Add {people(listed.length)}
      </Button>
    </div>
  )
}
