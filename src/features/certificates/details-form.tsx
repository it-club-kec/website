'use client'

import { useRouter } from 'next/navigation'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { ButtonLink } from '@/components/button'
import { Checkbox, ChipGroup } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { Field, Select, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import type { DesignKey } from '@/lib/certificates/designs'
import { designs } from '@/lib/certificates/designs'
import { type FormValues, formValues } from '@/lib/form-values'
import { formatDay } from '@/lib/time'
import { saveGroup, showPaper } from './actions'
import { groupPart, newGroup } from './addresses'
import { type Kind, kinds } from './group'
import { PaperPicture } from './paper-picture'
import type { EventChoice, SignerChoice } from './queries'

export type DetailsValues = {
  id?: number
  version?: number
  design: DesignKey
  kind: Kind
  event: string
  title: string
  projectUrl: string
  label: string
  from: string
  date: string
  length: string
  sentence: string
  signatures: string[]
}

const receivers = [
  { value: 'Took part', label: 'Participants' },
  { value: 'Winners', label: 'Winners' },
  { value: 'Volunteers', label: 'Volunteers' },
  { value: 'Mentors', label: 'Judges and mentors' },
  { value: 'Speakers', label: 'Speakers and helpers' },
]
const hints: Record<Kind, string> = {
  event: 'The certificates stay with this event, also when its name or date changes.',
  contribution: 'For work on a project over some time.',
  other: 'For anything that is not on the events page.',
}

/** The values of the form, as the actions want them. */
function read(values: FormValues, { id, version, design }: DetailsValues) {
  const text = (name: string) => String(values[name] ?? '')
  const kind = text('kind') as Kind
  return {
    ...(id && { id, version }),
    design,
    kind,
    event: kind === 'event' ? text('event') : '',
    title: text('title'),
    projectUrl: text('projectUrl'),
    label: text('label'),
    ...(values.from && { from: text('from') }),
    date: text('date'),
    length: text('length'),
    sentence: text('sentence'),
    signatures: Object.keys(values).flatMap((name) =>
      name.startsWith('signature.') && values[name] ? [name.slice(10)] : [],
    ),
  }
}

export function DetailsForm({
  details,
  events,
  signers,
  picture,
}: {
  details: DetailsValues
  events: EventChoice[]
  signers: SignerChoice[]
  /** The paper as it is saved, or as it starts. */
  picture: string
}) {
  const { push } = useRouter()
  const [kind, setKind] = useState(details.kind)
  const place = useRef<HTMLDivElement>(null)
  const sentenceIsMine = useRef(
    details.sentence !== designs[details.design].usual(details.title) && details.sentence !== '',
  )
  const { paper, show } = usePaper(picture)

  const set = (name: string, value: string) => {
    const control = place.current
      ?.closest('form')
      ?.querySelector<HTMLInputElement>(`[name="${name}"]`)
    if (control) control.value = value
  }
  const titleNow = (values: FormValues) =>
    values.kind === 'event'
      ? (events.find(({ id }) => String(id) === values.event)?.title ?? '')
      : String(values.title ?? '')

  function changed({ target }: FormEvent) {
    const form = place.current?.closest('form')
    if (!form) return
    const { name } = target as HTMLInputElement
    let values = formValues(form)
    if (name === 'sentence') sentenceIsMine.current = values.sentence !== ''
    if (name === 'event') {
      const event = events.find(({ id }) => String(id) === values.event)
      if (event) {
        set('date', event.date)
        set('length', event.length)
      }
    }
    if (['event', 'title', 'kind'].includes(name) && !sentenceIsMine.current) {
      const title = titleNow(values)
      set('sentence', title ? designs[details.design].usual(title) : '')
    }
    values = formValues(form)
    const { design, from, date, length, sentence, signatures } = read(values, details)
    show({
      design,
      ...(values.kind === 'contribution' && from && { from }),
      ...(date && { date }),
      title: titleNow(values),
      length,
      sentence,
      signatures: signatures.slice(0, 3),
    })
  }

  const labels = receivers.some(({ value }) => value === details.label)
    ? receivers
    : [...receivers, ...(details.label ? [{ value: details.label, label: details.label }] : [])]

  return (
    <Form
      action={(values: FormValues) => saveGroup(read(values, details))}
      onDone={({ id }) => push(groupPart(id, 'people'))}
      actions={
        <>
          <ButtonLink
            href={details.id ? groupPart(details.id, 'design') : newGroup(Number(details.event))}
            variant="secondary"
          >
            Back
          </ButtonLink>
          <SubmitButton>Next: people</SubmitButton>
        </>
      }
      className="gap-6 tablet:[&>:last-child]:justify-start"
    >
      <div
        ref={place}
        onChange={changed}
        className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]"
      >
        <div className="grid grid-cols-1 gap-6">
          <Box title="What is it for?" data-tour="certificate-kind">
            <ChipGroup
              label="What is it for?"
              name="kind"
              single
              options={Object.entries(kinds).map(([value, label]) => ({ value, label }))}
              defaultValue={details.kind}
              onChange={(value) => setKind(value as Kind)}
              hint={hints[kind]}
              className="[&_legend]:sr-only"
            />
          </Box>
          <Box title="What it says" data-tour="certificate-words">
            {kind === 'event' ? (
              <Select
                label="Event"
                name="event"
                defaultValue={details.event}
                options={events.map(({ id, title, date }) => ({
                  value: String(id),
                  label: `${title}, ${formatDay(`${date}T12:00:00Z`)}`,
                }))}
                hint="Fills in the date, length and sentence."
                required
              />
            ) : (
              <Field
                label={kind === 'contribution' ? 'Project' : 'Title'}
                name="title"
                defaultValue={details.title}
                maxLength={120}
                required
              />
            )}
            {kind === 'contribution' && (
              <Field
                label="Link to the project"
                name="projectUrl"
                type="url"
                defaultValue={details.projectUrl}
                placeholder="https://github.com/"
                hint="If it has one. Only the team sees it."
                maxLength={300}
              />
            )}
            <div className="grid grid-cols-1 items-start gap-4 tablet:grid-cols-3">
              {kind === 'contribution' && (
                <Field label="From" name="from" type="date" defaultValue={details.from} required />
              )}
              <Field
                label={kind === 'contribution' ? 'Until' : 'Date'}
                name="date"
                type="date"
                defaultValue={details.date}
                required
              />
              {kind !== 'contribution' && (
                <Field
                  label="Length"
                  name="length"
                  defaultValue={details.length}
                  placeholder="3 hours"
                  maxLength={40}
                />
              )}
              <Select
                label="Given to"
                name="label"
                defaultValue={details.label}
                options={labels}
                placeholder="Everybody"
              />
            </div>
            <TextArea
              label="Sentence"
              name="sentence"
              defaultValue={details.sentence}
              rows={4}
              maxLength={400}
              hint="It stands under the name."
            />
          </Box>
          <Box
            title="Signatures"
            data-tour="certificate-signatures"
            side={<Badge>Admins only</Badge>}
          >
            {signers.length > 0 ? (
              <fieldset className="-my-3 min-w-0">
                <legend className="sr-only">Who signs, at most 3</legend>
                {signers.map(({ id, name, title }) => (
                  <Checkbox
                    key={id}
                    name={`signature.${id}`}
                    defaultChecked={details.signatures.includes(String(id))}
                    label={
                      <span className="flex flex-wrap justify-between gap-x-4 gap-y-1">
                        <span className="min-w-0 wrap-anywhere">
                          {name}, {title}
                        </span>
                        <Badge tone="warning">Asks first</Badge>
                      </span>
                    }
                  />
                ))}
              </fieldset>
            ) : (
              <p className="text-muted">
                There are no signatures yet. An admin can add them. You can go on without them until
                the last step.
              </p>
            )}
            <Alert title="Signatures stay hidden">
              They are added on the server after an admin approves this group. Nobody can see or
              download the file.
            </Alert>
          </Box>
        </div>
        <Box title="Preview" data-tour="certificate-preview">
          <PaperPicture src={paper} alt="The certificate with what you wrote" />
          <p className="type-body-sm text-muted">The lines stay empty until an admin approves.</p>
        </Box>
      </div>
    </Form>
  )
}

/** Draws again when somebody stopped typing for a moment. A late answer never covers a newer one. */
function usePaper(first: string) {
  const [paper, setPaper] = useState(first)
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined)
  const newest = useRef(0)
  useEffect(() => () => clearTimeout(wait.current), [])
  function show(values: Parameters<typeof showPaper>[0]) {
    clearTimeout(wait.current)
    const mine = ++newest.current
    wait.current = setTimeout(async () => {
      const answer = await showPaper(values).catch(() => null)
      if (answer?.ok && mine === newest.current) setPaper(answer.data)
    }, 500)
  }
  return { paper, show }
}
