'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Button, ButtonLink } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { Field, Select, TextArea } from '@/components/field'
import { FileUpload } from '@/components/file-upload'
import { Table } from '@/components/table'
import { useToast } from '@/components/toast'
import { readFile, readTable, type Table as Cells } from '@/features/certificates/names'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { importPeople, knownPeople } from './actions'
import {
  cut,
  emailProblem,
  guessAll,
  isWrong,
  nameProblem,
  readRows,
  type Columns,
  type Row,
} from './rows'
import { mostPeople } from './schema'

const atOnce = 10
const people = (count: number) => amount(count, 'person', 'people')
const none = { there: new Set<string>(), left: new Set<string>() }

type Read = { id: number; from: string; table: Cells; columns: Columns }

/** Reads a list here in the browser. Nobody is added before somebody presses "Add". */
export function ImportList() {
  const [read, setRead] = useState<Read | null>(null)
  const [problem, setProblem] = useState('')
  const [pasted, setPasted] = useState('')
  const round = useRef(0)

  function take(text: string, from: string) {
    const table = readTable(text)
    setProblem(table.length ? '' : 'We found nobody in it.')
    round.current += 1
    setRead(table.length ? { id: round.current, from, table, columns: guessAll(table) } : null)
  }

  async function choose(file: File | null) {
    setRead(null)
    setProblem('')
    setPasted('')
    if (!file) return
    const found = readFile(new Uint8Array(await file.arrayBuffer()))
    if ('problem' in found) setProblem(found.problem)
    else take(found.text, file.name)
  }

  const source = (
    <>
      <FileUpload
        name="file"
        label="Choose a CSV file, or drop it here"
        hint="One line for each person. At most 2 MB."
        accept=".csv,.tsv,.txt,.xlsx,.xls"
        maxMegabytes={2}
        onFile={(file) => void choose(file)}
      />
      <TextArea
        name="rows"
        label="Or copy the rows from Excel or Google Sheets and paste them here"
        rows={2}
        value={pasted}
        onChange={({ target }) => {
          setPasted(target.value)
          if (target.value.trim()) take(target.value, 'A copied sheet')
          else setRead(null)
        }}
      />
      {problem && <Alert tone="danger" title={problem} live />}
      {read && (
        <p role="status" className="type-body-sm text-muted">
          {amount(read.table.length, 'row')} found
        </p>
      )}
    </>
  )
  return <Look read={read} source={source} />
}

type Change = { name: string; email: string }

function Look({ read, source }: { read: Read | null; source: React.ReactNode }) {
  const say = useToast()
  const router = useRouter()
  const heading = useRef<HTMLHeadingElement>(null)
  const [columns, setColumns] = useState(read?.columns)
  /** What somebody typed for a row, or null when they left it out. */
  const [changes, setChanges] = useState(new Map<number, Change | null>())
  const [shown, setShown] = useState(atOnce)
  const [hasAgreed, setHasAgreed] = useState(false)
  const [asksForTick, setAsksForTick] = useState(false)
  const [known, setKnown] = useState(none)

  // Another list starts again, but the field with the file has to stay, so a `key` cannot do this.
  const [shownId, setShownId] = useState(read?.id)
  if (shownId !== read?.id) {
    setShownId(read?.id)
    setColumns(read?.columns)
    setChanges(new Map())
    setShown(atOnce)
    setHasAgreed(false)
    setAsksForTick(false)
    setKnown(none)
  }
  const add = useAction(importPeople, ({ added, filled, gone }) => {
    const parts = [
      `${people(added)} added`,
      filled > 0 && `${filled} filled up`,
      gone > 0 && `${gone} left out, because they left the list before`,
    ]
    say({ message: parts.filter(Boolean).join(', ') })
    router.push('/dashboard/contacts')
  })

  const table = read?.table
  const found = useMemo(
    () => (table && columns ? readRows(table, columns) : { rows: [], doubles: 0, badPhones: 0 }),
    [table, columns],
  )
  const listed = found.rows.flatMap((row): Row[] => {
    const change = changes.get(row.line)
    if (change === null) return []
    return [change ? { ...row, ...change, email: change.email.trim().toLowerCase() } : row]
  })
  const good = [...new Set(listed.filter((row) => !isWrong(row)).map(({ email }) => email))]
  const asked = good.length <= mostPeople ? good.join('\n') : ''

  useEffect(() => {
    if (!asked) return
    let isOld = false
    // A pause, because the emails change with every letter that somebody types.
    const timer = setTimeout(async () => {
      const answer = await knownPeople({ emails: asked.split('\n') }).catch(() => null)
      // Without an answer the import still does the right thing. It only cannot say so before.
      if (isOld || !answer?.ok) return
      setKnown({ there: new Set(answer.data.there), left: new Set(answer.data.left) })
    }, 400)
    return () => {
      isOld = true
      clearTimeout(timer)
    }
  }, [asked])

  const names = table?.[0]?.map((cell, at) =>
    columns?.hasHeading && cell ? cell : `Column ${at + 1}, like “${cell}”`,
  )
  const options = (names ?? []).map((label, at) => ({ value: String(at), label }))
  const both = read?.columns.name.length === 2 ? read.columns.name : null
  const nameOptions = both
    ? [{ value: both.join(), label: both.map((at) => names?.[at]).join(' and ') }, ...options]
    : options
  const setColumn = (next: Partial<Columns>) => {
    if (columns) setColumns({ ...columns, ...next })
    setChanges(new Map())
  }
  const change = (line: number, next: Change | null) => setChanges(new Map(changes).set(line, next))
  const column = (key: 'email' | 'phone' | 'class' | 'college', label: string) => (
    <Select
      name={key}
      label={label}
      options={options}
      placeholder="Not in this list"
      value={String(columns?.[key] ?? '')}
      onChange={({ target }) =>
        setColumn({ [key]: target.value === '' ? null : Number(target.value) })
      }
    />
  )

  // A row stays in place after it was corrected, so nobody loses it while typing.
  const toFix = found.rows.filter(
    (row) => changes.get(row.line) !== null && (isWrong(row) || changes.has(row.line)),
  )
  const wrong = listed.filter(isWrong).length
  const there = listed.filter(({ email }) => known.there.has(email)).length
  const left = listed.filter(({ email }) => known.left.has(email)).length
  const coming = listed.filter(({ email }) => !known.left.has(email))
  const facts = [
    there > 0 &&
      (there === 1
        ? 'One person is already a contact, so we only add what is new.'
        : `${there} people are already contacts, so we only add what is new.`),
    left > 0 &&
      (left === 1
        ? 'One person left the list before, so we leave them out.'
        : `${left} people left the list before, so we leave them out.`),
    found.doubles > 0 &&
      `${amount(found.doubles, 'row has', 'rows have')} an email that is there already, so we take the first.`,
    found.badPhones > 0 &&
      `We could not read ${amount(found.badPhones, 'phone number')}. These people come in without one.`,
  ].filter((fact) => typeof fact === 'string')
  const ready = (row: Row) => {
    if (!row.email) return 'Add email'
    if (isWrong(row)) return 'Correct it'
    if (known.left.has(row.email)) return 'Left the list'
    return known.there.has(row.email) ? 'Already there' : 'Yes'
  }

  function send() {
    if (!hasAgreed) return setAsksForTick(true)
    add.run({
      agreed: true,
      from: cut(read?.from ?? '', 200),
      people: coming.map(({ name, email, phone, college, class: year }) => ({
        name,
        email,
        phone,
        college,
        class: year,
      })),
    })
  }

  return (
    <>
      <Box title="Your file">
        <div data-tour="import-file" className="grid grid-cols-1 gap-4">
          {source}
        </div>
        {read && (
          <>
            <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
              <Select
                name="names"
                label="Names are in"
                options={nameOptions}
                placeholder="Choose a column"
                value={columns?.name.join() ?? ''}
                onChange={({ target }) =>
                  setColumn({ name: target.value ? target.value.split(',').map(Number) : [] })
                }
              />
              {column('email', 'Emails are in')}
              {column('phone', 'Phone numbers are in')}
              {column('class', 'Class or semester is in')}
              {column('college', 'College or school is in')}
            </div>
            <div data-tour="import-agreed">
              <Checkbox
                name="agreed"
                label="These people agreed to hear from the club"
                checked={hasAgreed}
                error={asksForTick && !hasAgreed ? 'Only add people who said yes.' : undefined}
                onChange={({ target }) => setHasAgreed(target.checked)}
                required
              />
            </div>
          </>
        )}
      </Box>
      {read && (
        <section
          aria-labelledby="found"
          data-tour="import-found"
          className="grid grid-cols-1 gap-4"
        >
          <h2 id="found" ref={heading} tabIndex={-1} className="type-heading-sm outline-none">
            {people(listed.length)}
          </h2>
          {(wrong > 0 || facts.length > 0) && (
            <Alert
              tone={wrong ? 'warning' : 'info'}
              title={wrong ? `${amount(wrong, 'row needs', 'rows need')} a look` : 'Good to know'}
            >
              {wrong > 0 && <p>Correct them below, or leave them out.</p>}
              {facts.map((fact) => (
                <p key={fact}>{fact}</p>
              ))}
            </Alert>
          )}
          {toFix.length > 0 && (
            <ul aria-label="Rows that need a look" className="grid grid-cols-1 gap-6">
              {toFix.slice(0, shown).map((row) => {
                const { line } = row
                const { name, email } = changes.get(line) ?? row
                return (
                  <li
                    key={line}
                    className="grid grid-cols-1 items-start gap-4 border-b border-default pb-6 tablet:grid-cols-[1fr_1fr_auto]"
                  >
                    <Field
                      name={`name.${line}`}
                      label={`Name in row ${line}`}
                      value={name}
                      error={nameProblem(name)}
                      onChange={({ target }) => change(line, { name: target.value, email })}
                    />
                    <Field
                      name={`email.${line}`}
                      label={`Email in row ${line}`}
                      value={email}
                      error={emailProblem(email)}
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
          )}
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
          {listed.length > 0 && (
            <Table
              caption="The first people in your list"
              rows={listed.slice(0, 5)}
              rowKey={({ line }) => line}
              columns={[
                {
                  label: 'Name',
                  strong: true,
                  cell: ({ name, email }) => (
                    <span className="grid grid-cols-1 wrap-anywhere">
                      {name || 'No name'}
                      <span className="type-body-md tablet:hidden">{email || 'No email'}</span>
                    </span>
                  ),
                },
                {
                  label: 'Email',
                  wide: true,
                  cell: ({ email }) => <span className="wrap-anywhere">{email || 'No email'}</span>,
                },
                { label: 'Class', wide: true, cell: (row) => row.class },
                { label: 'Ready', align: 'end', cell: ready },
              ]}
            />
          )}
          {listed.length > 5 && (
            <p className="type-body-sm text-muted">Showing 5 of {listed.length}</p>
          )}
          {listed.length > mostPeople && (
            <Alert tone="danger" title={`Import at most ${mostPeople} people at once`} />
          )}
          {add.message && <Alert tone="danger" title={add.message} live />}
        </section>
      )}
      <div className="flex flex-wrap gap-3">
        <ButtonLink href="/dashboard/contacts" variant="secondary">
          Back
        </ButtonLink>
        {read && (
          <Button
            data-tour="import-buttons"
            disabled={!coming.length || wrong > 0 || listed.length > mostPeople}
            loading={add.pending}
            onClick={send}
          >
            Add {people(coming.length)}
          </Button>
        )}
      </div>
    </>
  )
}
