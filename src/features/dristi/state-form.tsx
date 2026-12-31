'use client'

import type { Route } from 'next'
import { useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { RadioGroup } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { TextLink } from '@/components/link'
import { useToast } from '@/components/toast'
import { registrationChanges } from '@/features/events/event'
import { openTimes } from '@/features/events/opening'
import { formatDay, formatMoment, formatTime, fromNepalInput, nepalDay } from '@/lib/time'
import { useNow } from '@/lib/use-now'
import { arenaNames } from './arena'
import { CountOrWords } from './countdown'
import { countOf, dristiNamed } from './edition'
import { festivalMoments, festivalStage } from './stage'
import { saveState } from './state-actions'
import type { FestivalToEdit, NextToEdit } from './state-box'
import type { DristiState } from './state-schema'
import { list } from './words'

const inputMoment = (at: string | null) =>
  at ? `${nepalDay(Date.parse(at))}T${formatTime(at)}` : ''

/** Null while the time is not complete. */
const chosenTime = (typed: string) =>
  /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(typed) && !Number.isNaN(Date.parse(typed))
    ? fromNepalInput(typed.slice(0, 10), typed.slice(11))
    : null

/** The same as `dristi_opens` in the database, for a time that is not saved yet. */
function opensWith(festival: FestivalToEdit, opens: string): FestivalToEdit {
  const waiting = <Part extends { startsAt: string; endsAt: string }>(
    part: Part,
    closes: string | null,
  ) =>
    openTimes({
      ...{ starts_at: part.startsAt, ends_at: part.endsAt, closes_at: closes },
      held_until: Date.parse(part.startsAt) < Date.parse(opens) ? opens : null,
    })
  const { startsAt, endsAt } = waiting(festival, null)
  return {
    ...festival,
    ...{ startsAt, endsAt },
    arenas: festival.arenas.map((part) => {
      const { closesAt, ...times } = waiting(part, part.registration.closesAt)
      const { startsAt, endsAt } = times
      return { ...part, startsAt, endsAt, registration: { ...part.registration, closesAt } }
    }),
  }
}

const later = (a: string, b: string | null) => (b && Date.parse(b) > Date.parse(a) ? b : a)

const stateNames: Record<DristiState, string> = {
  unsure: 'Not sure yet',
  countdown: 'Countdown',
  on: 'Dristi is on',
}

/** What visitors see now, from what is saved and the clock. A countdown that ends turns into "on" by itself. */
function savedState(next: NextToEdit, festival: FestivalToEdit | null, now: number): DristiState {
  if (next.shown || !festival) return 'unsure'
  const { openedAt, startsAt, countdown } = festival
  const opens = openedAt ?? later(startsAt, countdown.isOn ? countdown.to : null)
  return Date.parse(opens) <= now ? 'on' : 'countdown'
}

export function StateForm({
  festival,
  next,
  isOther,
  madeAt,
}: {
  festival: FestivalToEdit | null
  next: NextToEdit
  /** Visitors see another festival than this one. */
  isOther: boolean
  madeAt: number
}) {
  const [picked, setPicked] = useState<DristiState | null>(null)
  const [soon, setSoon] = useState({ edition: next.edition, line: next.line })
  const [typed, setTyped] = useState(() => ({
    ...{ edition: festival?.edition ?? '', own: Boolean(festival?.countdown.to) },
    ...{ to: inputMoment(festival?.countdown.to ?? null), words: festival?.countdown.words ?? '' },
    ...{ after: festival?.countdown.after ?? '', details: festival?.detailsShown ?? true },
  }))
  // From our own last save, and not from the page: that can bring the versions of somebody else.
  const [versions, setVersions] = useState({
    nextVersion: next.version,
    version: festival?.version ?? null,
  })
  const say = useToast()
  const to = typed.own ? chosenTime(typed.to) : null
  const now = useNow(madeAt, [
    ...(to ? [Date.parse(to)] : []),
    ...(festival
      ? [...festivalMoments(festival), ...festival.arenas.flatMap(registrationChanges)]
      : []),
  ])
  const live = savedState(next, festival, now)
  const state = picked ?? live
  const isOver = festival ? festivalStage(festival, now).is === 'over' : false
  const hasStarted = festival ? Date.parse(festival.startsAt) <= now : false

  const change = (name: string) => (event: { target: { value: string } }) =>
    setTyped((now) => ({ ...now, [name]: event.target.value }))
  const field = (name: 'edition' | 'to' | 'words' | 'after') => ({
    ...{ name, value: typed[name], onChange: change(name) },
  })
  const soonField = (name: 'edition' | 'line') => ({
    ...{ name, value: soon[name] },
    onChange: (event: { target: { value: string } }) =>
      setSoon((now) => ({ ...now, [name]: event.target.value })),
  })

  function save() {
    const { nextVersion, version } = versions
    if (state === 'unsure' || !festival) {
      return saveState({ state: 'unsure', nextVersion, ...soon })
    }
    const { edition, after, details, words, to } = typed
    const base = { festival: festival.id, nextVersion, version, edition, after }
    if (state === 'on') return saveState({ ...base, state })
    return saveState(
      typed.own
        ? { ...base, state, details, own: true, to, words }
        : { ...base, state, details, own: false },
    )
  }

  const early = festival?.arenas.filter(
    ({ startsAt }) => to && Date.parse(to) > now && Date.parse(startsAt) < Date.parse(to),
  )
  const edition = (
    <Field
      label="Number"
      maxLength={12}
      autoComplete="off"
      hint="Like 4.0. It stands after Dristi at the top of the page. Leave it empty to say only “Dristi”."
      {...(state === 'unsure' ? soonField('edition') : field('edition'))}
    />
  )
  return (
    <Box
      title="What do visitors see?"
      side={
        <Badge
          className="shrink! wrap-anywhere"
          tone={live === 'on' ? 'success' : live === 'countdown' ? 'info' : 'neutral'}
        >
          {`Now: ${isOther && live !== 'unsure' ? 'another one' : isOver && live === 'on' ? 'Dristi is over' : stateNames[live]}`}
        </Badge>
      }
    >
      <Form
        action={save}
        onDone={(saved) => {
          setVersions((now) => ({
            nextVersion: saved.nextVersion,
            version: saved.version ?? now.version,
          }))
          setPicked(null)
          say({ message: 'Saved. The site shows it now.' })
        }}
        actions={<SubmitButton>Save and show it</SubmitButton>}
      >
        <RadioGroup
          label="Dristi"
          name="state"
          look="cards"
          columns
          required
          value={state}
          onChange={(value) => setPicked(value as DristiState)}
          options={[
            {
              value: 'unsure',
              label: 'Not sure yet',
              description: 'What Dristi is, questions, and Discord. No dates, no countdown.',
            },
            {
              value: 'countdown',
              label: 'Countdown',
              description: 'The time that is left. With the events, or without.',
              disabled: !festival,
            },
            {
              value: 'on',
              label: 'Dristi is on',
              description: 'Every event, the plan and the live boards.',
              disabled: !festival,
            },
          ]}
        />
        {!festival && (
          <Alert title="For a countdown the site needs a festival">
            Make an event of the kind Festival in{' '}
            <TextLink href="/dashboard/events/new">Events</TextLink> first. Its dates are the dates
            of Dristi.
          </Alert>
        )}
        {festival && state !== 'unsure' && !festival.isPublished && (
          <Alert tone="warning" title={`${festival.title} is a draft`}>
            Visitors see it only when you publish it.{' '}
            <TextLink href={`/dashboard/events/${festival.id}/details` as Route}>
              Open the event
            </TextLink>
          </Alert>
        )}
        {festival?.isPublished && state !== 'unsure' && isOther && (
          <Alert tone="warning" title="Visitors see another festival">
            The site shows the published festival with the latest date that has an event. Choose an
            event for this one, or keep its events secret.
          </Alert>
        )}
        {state === 'on' && isOver && (
          <Alert tone="warning" title="The dates of this festival are over">
            So the page says that it ended. Change its dates in Events, or make a new festival.
          </Alert>
        )}
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-2">
          <div className="grid min-w-0 grid-cols-1 gap-6">
            {state === 'unsure' && (
              <>
                <TextArea
                  label="One sentence"
                  rows={2}
                  maxLength={160}
                  hint="It stands under the name. Leave it empty for our own sentence."
                  {...soonField('line')}
                />
              </>
            )}
            {state === 'countdown' && festival && (
              <>
                <RadioGroup
                  label="Count down to"
                  name="way"
                  required
                  value={typed.own ? 'own' : 'next'}
                  onChange={(way) => setTyped({ ...typed, own: way === 'own' })}
                  options={[
                    {
                      value: 'next',
                      label: `The start of the festival, ${formatMoment(festival.startsAt)}`,
                      description: typed.details
                        ? 'Before that it counts to the start and the end of sign-up.'
                        : undefined,
                    },
                    { value: 'own', label: 'A time I choose' },
                  ]}
                />
                {!typed.own && hasStarted && (
                  <Alert tone="warning" title="The festival has started already">
                    So the page says that it is on. Choose a later time to count down.
                  </Alert>
                )}
                {typed.own && (
                  <>
                    <Field
                      label="Day and time"
                      type="datetime-local"
                      hint="Time in Nepal."
                      required
                      {...field('to')}
                    />
                    {to && Date.parse(to) <= now && (
                      <Alert title="This time has passed">Choose a later time to count down.</Alert>
                    )}
                    {typed.details && early && early.length > 0 && (
                      <Alert
                        tone="warning"
                        title={`${early.length > 1 ? 'Some events have' : 'One event has'} an earlier date`}
                      >
                        {list(early.map(({ arena }) => arenaNames[arena]))}: the website keeps{' '}
                        {early.length > 1 ? 'them' : 'it'} closed until this time. Correct the date
                        in Events, because emails still say the old one.
                      </Alert>
                    )}
                    <Field
                      label="Words above the numbers"
                      maxLength={40}
                      placeholder="The doors open in"
                      required
                      {...field('words')}
                    />
                  </>
                )}
                <RadioGroup
                  label="The events"
                  name="details"
                  required
                  value={typed.details ? 'show' : 'hide'}
                  onChange={(value) => setTyped({ ...typed, details: value === 'show' })}
                  options={[
                    {
                      value: 'show',
                      label: 'Show them',
                      description: 'The events, the plan and sign-up stand under the countdown.',
                    },
                    {
                      value: 'hide',
                      label: 'Keep them secret until it opens',
                      description:
                        'They show nowhere on the website, and nobody can sign up. At zero they come by themselves.',
                    },
                  ]}
                />
              </>
            )}
            {state !== 'unsure' && (
              <Field
                label={state === 'on' ? 'Words at the top' : 'Words at zero'}
                maxLength={40}
                hint={
                  state === 'on' ? undefined : 'They take the place of the numbers when it opens.'
                }
                required
                {...field('after')}
              />
            )}
            {state === 'on' && (
              <p className="type-body-sm text-muted">
                Each event still starts at its own time. You change that in Events.
              </p>
            )}
            {edition}
          </div>
          <Preview name={state === 'unsure' ? soon.edition : typed.edition}>
            {state === 'unsure' || !festival ? (
              <>
                {soon.line && <p className="text-muted wrap-anywhere">{soon.line}</p>}
                <p className="text-muted">
                  Then what Dristi is, questions and Discord. No date and no countdown.
                </p>
              </>
            ) : (
              <Planned {...{ festival, typed, state, to, now, madeAt }} />
            )}
          </Preview>
        </div>
      </Form>
    </Box>
  )
}

const Preview = ({ name, children }: { name: string; children: ReactNode }) => (
  <section
    data-theme="dark"
    aria-label="How it looks"
    className="grid min-w-0 grid-cols-1 justify-items-center gap-6 bg-canvas p-[min(1.5rem,5vw)] text-center text-default"
  >
    <p className="type-heading-xl wrap-anywhere">{dristiNamed(name)}</p>
    {children}
  </section>
)

function Planned({
  festival,
  typed,
  state,
  to,
  now,
  madeAt,
}: {
  festival: FestivalToEdit
  typed: { own: boolean; words: string; after: string; details: boolean }
  state: 'countdown' | 'on'
  to: string | null
  now: number
  madeAt: number
}) {
  if (state === 'on') {
    return (
      <>
        <p className="type-heading-lg wrap-anywhere">{typed.after}</p>
        <p className="text-muted">Then every event, the plan and the live boards.</p>
      </>
    )
  }
  if (typed.own && !to) return <p className="text-muted">Choose a day and a time.</p>
  const days = opensWith(festival, later(festival.startsAt, to))
  const shown = typed.details ? days : { ...days, arenas: [] }
  const count = countOf({ isOn: true, to, words: typed.words, after: typed.after }, shown, now)
  const stage = festivalStage(shown, now)
  return (
    <>
      {count ? (
        <CountOrWords count={count} madeAt={madeAt} />
      ) : (
        <p className="text-muted">This festival is over, so its page shows no countdown.</p>
      )}
      {count && 'after' in count && stage.is === 'before' && (
        <p className="type-heading-md">
          It starts on {formatDay(new Date(stage.startsAt).toISOString())}
        </p>
      )}
      <p className="text-muted">
        {typed.details
          ? 'Then the events, the plan and sign-up.'
          : 'Then what Dristi is, questions and Discord. No word about the events.'}
      </p>
    </>
  )
}
