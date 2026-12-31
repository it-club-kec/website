'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useRef, useState, type FormEvent, type ReactNode, type RefObject } from 'react'
import { Writer } from '@/components/writer/writer'
import { ButtonLink } from '@/components/button'
import { EventCard } from '@/components/cards/event-card'
import { Checkbox } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { PageHead } from '@/components/dashboard/page-head'
import { Field, Select, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard, type LeaveAsker } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import type { SitePicture } from '@/features/media/picture'
import { CoverField } from '@/features/media/picture-field'
import { eventSteps } from '@/features/tour/steps/events'
import type { Block } from '@/lib/blocks'
import { formValues, type FormValues } from '@/lib/form-values'
import { drawnCover } from '@/lib/picture'
import { makeSlug } from '@/lib/slug'
import { amount, fromNepalInput } from '@/lib/time'
import { useEditing } from '@/lib/use-editing'
import { saveDetails } from './actions'
import { eventKinds, type EventKind } from './event'
import { EventHead, eventPart } from './event-head'
import { useEventMenu, type MenuEvent } from './event-menu'
import { daysOf, ScheduleFields } from './schedule-fields'
import type { Details, Step } from './schema'
import { TellPeople } from './tell-people'

const kinds = Object.entries(eventKinds).map(([value, label]) => ({ value, label }))
const address = '/events/'

const names: Record<keyof Details, string> = {
  title: 'title',
  slug: 'link',
  date: 'date',
  starts: 'start',
  ends: 'end',
  lastDay: 'last day',
  place: 'place',
  kind: 'kind',
  summary: 'what people will do',
  coverKey: 'cover',
  coverId: 'cover picture',
  blocks: 'text',
  schedule: 'schedule',
}

const empty: Details = {
  title: '',
  slug: '',
  date: '',
  starts: '',
  ends: '',
  place: '',
  kind: 'workshop',
  summary: '',
  coverKey: 'general-color',
  coverId: '',
  blocks: '[]',
  schedule: [],
}

/** The form holds one flat list of values. The action takes the schedule as a list of lines. */
export function readDetails(values: FormValues): Details {
  const lines: Partial<Step>[] = []
  const rest: FormValues = {}
  for (const [name, value] of Object.entries(values)) {
    const [, index, field] = name.match(/^schedule\.(\d+)\.(\w+)$/) ?? []
    if (index && field) lines[Number(index)] = { ...lines[Number(index)], [field]: value }
    else if (name !== 'otherDay') rest[name] = value
  }
  const schedule = lines.map(
    ({ day = '0', time = '', title = '', details = '', isBreak = false }) => ({
      day,
      time,
      title,
      details,
      isBreak,
    }),
  )
  const slug = String(rest.slug ?? '').replace(address, '')
  return { ...(rest as unknown as Details), slug, schedule }
}

/** `text` is a line such as "Saved 4 minutes ago". */
type SavedEvent = MenuEvent & { version: number; text: string }

/** Next keeps a page that somebody left, so a link to a new event starts an empty form. */
export function NewEventForm() {
  return <NewEvent key={useRouter().bfcacheId} />
}

/** It has no other pages and no menu yet. */
function NewEvent() {
  const router = useRouter()
  return (
    <DetailsForm
      details={empty}
      pictures={[]}
      head={(button) => (
        <PageHead
          title="New event"
          text="It is a draft until you publish it."
          tour={eventSteps.details}
        >
          {button('Save the draft', false, 'primary')}
        </PageHead>
      )}
      onSaved={(id) => router.replace(`/dashboard/events/${id}/details` as Route)}
    />
  )
}

export function EventForm({
  event,
  details,
  pictures,
}: {
  event: SavedEvent
  details: Details
  pictures: SitePicture[]
}) {
  const { id, slug, title, text, isPublished } = event
  const guard = useRef<LeaveAsker>(null)
  const menu = useEventMenu(event, false, guard)
  const page = isPublished ? `/events/${slug}` : `/dashboard/events/${id}/preview`
  return (
    <>
      <DetailsForm
        event={event}
        details={details}
        pictures={pictures}
        guard={guard}
        head={(button) => (
          <EventHead id={id} title={title} text={text} current="details" tour={eventSteps.details}>
            <ButtonLink href={page as Route} prefetch={false} variant="secondary" size="md">
              {isPublished ? 'See the page' : 'Preview'}
            </ButtonLink>
            {button('Save', false, isPublished ? 'primary' : 'secondary')}
            {!isPublished && button('Publish', true, 'primary')}
            {menu.button}
          </EventHead>
        )}
      />
      {menu.dialogs}
    </>
  )
}

type SaveButton = (words: string, publish: boolean, look: 'primary' | 'secondary') => ReactNode

function DetailsForm({
  event,
  details,
  pictures,
  guard,
  head,
  onSaved,
}: {
  /** Left out for a new event. */
  event?: { id: number; version: number; isPublished: boolean }
  details: Details
  pictures: SitePicture[]
  guard?: RefObject<LeaveAsker | null>
  head: (button: SaveButton) => ReactNode
  onSaved?: (id: number) => void
}) {
  const say = useToast()
  const router = useRouter()
  const isPublishing = useRef(false)
  const [known, setKnown] = useState(pictures)
  const [toTell, setToTell] = useState<{ people: number; signUpMoved: boolean } | null>(null)
  const { round, values, both, form, save } = useEditing({
    loaded: details,
    version: event?.version ?? 0,
    read: readDetails,
  })

  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  /** The first save opens another page, and words typed until then would not come along. */
  const [isMoving, setIsMoving] = useState(false)
  async function send(typed: FormValues) {
    setIsMoving(!event)
    const answer = await save(typed, async (mine, version) => {
      const answer = await saveDetails({
        ...mine,
        ...(event && { id: event.id, version, wasPublished: event.isPublished }),
        publish: isPublishing.current,
      })
      if (!answer.ok) return answer
      const { details: current, ...data } = answer.data
      setKnown(data.pictures)
      return { ok: true, data: { ...data, current } }
    }).catch((error: unknown) => {
      setIsMoving(false)
      throw error
    })
    if (answer.ok && answer.data.saved) setLastSaved(typed)
    else setIsMoving(false)
    return answer
  }

  const button: SaveButton = (words, publish, look) => (
    <SubmitButton
      size="md"
      variant={look}
      onClick={() => (isPublishing.current = publish)}
      className="justify-self-start"
    >
      {words}
    </SubmitButton>
  )
  return (
    <>
      <Form
        key={round}
        action={send}
        onDone={({ saved, id, toTell, signUpMoved }) => {
          if (!saved) return
          if (toTell > 0) setToTell({ people: toTell, signUpMoved })
          say({
            message: isPublishing.current ? 'Published. It is on the website now.' : 'Saved',
            ...(signUpMoved && {
              message: `${isPublishing.current ? 'Published' : 'Saved'}. The times for sign-up moved too.`,
              action: {
                label: 'See them',
                onPress: () => router.push(eventPart(id, 'registration')),
              },
            }),
          })
          onSaved?.(id)
        }}
        className="gap-5 tablet:gap-6 desktop:gap-8"
      >
        {head(button)}
        {both && event && (
          <EditedTogether
            parts={both.map((part) => names[part])}
            theirs={`/dashboard/events/${event.id}/details` as Route}
          />
        )}
        <div ref={form} inert={isMoving}>
          <Fields
            details={values}
            pictures={known}
            isNew={!event}
            save={button(event ? 'Save' : 'Save the draft', false, 'primary')}
          />
        </div>
        <LeaveGuard ref={guard} saved={lastSaved} hasMore={both !== null} />
      </Form>
      {event && (
        <TellPeople id={event.id} open={toTell !== null} onClose={() => setToTell(null)}>
          {toTell && (
            <p>
              The time or the place is new. {amount(toTell.people, 'person', 'people')} signed up
              and {toTell.people === 1 ? 'does' : 'do'} not know yet. The email shows the new date,
              time and place.
            </p>
          )}
          {toTell?.signUpMoved && <p>The times for sign-up moved too.</p>}
        </TellPeople>
      )}
    </>
  )
}

function Fields({
  details,
  pictures,
  isNew,
  save,
}: {
  details: Details
  pictures: SitePicture[]
  isNew: boolean
  save: ReactNode
}) {
  const [now, setNow] = useState(details)
  const [hasLastDay, setHasLastDay] = useState(Boolean(details.lastDay))
  const linkIsMine = useRef(!isNew)
  const blocks = JSON.parse(details.blocks) as Block[]

  function changed({ target, currentTarget }: FormEvent<HTMLDivElement>) {
    const form = currentTarget.closest('form')
    if (!form) return
    const { name, value } = target as HTMLInputElement
    if (name === 'slug') linkIsMine.current = value !== ''
    if (name === 'title' && !linkIsMine.current) {
      const link = form.elements.namedItem('slug') as HTMLInputElement
      link.value = address + makeSlug(value)
    }
    setNow(readDetails(formValues(form)))
  }

  return (
    <div
      onInput={changed}
      className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]"
    >
      <div className="grid grid-cols-1 gap-6">
        <Box title="Details" data-tour="event-details">
          <Field label="Title" name="title" defaultValue={details.title} maxLength={120} required />
          <Field
            label="Link"
            name="slug"
            defaultValue={details.slug && address + details.slug}
            hint={
              isNew
                ? 'It follows the title until you change it.'
                : 'An old link of a published event goes on working.'
            }
            maxLength={200}
            autoCapitalize="none"
            spellCheck={false}
            required
          />
          <div className="grid grid-cols-1 gap-4 tablet:grid-cols-3">
            <Field label="Date" name="date" type="date" defaultValue={details.date} required />
            <Field
              label="Starts"
              name="starts"
              type="time"
              defaultValue={details.starts}
              required
            />
            <Field label="Ends" name="ends" type="time" defaultValue={details.ends} required />
          </div>
          <div className="grid grid-cols-1 items-start gap-x-4 tablet:grid-cols-3">
            <Checkbox
              label="It ends on another day"
              name="otherDay"
              defaultChecked={hasLastDay}
              onChange={(event) => setHasLastDay(event.target.checked)}
              className="tablet:col-span-2"
            />
            {hasLastDay && (
              <Field
                label="Last day"
                name="lastDay"
                type="date"
                defaultValue={details.lastDay}
                required
              />
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
            <Field label="Place" name="place" defaultValue={details.place} maxLength={120} />
            <Select label="Kind" name="kind" options={kinds} defaultValue={details.kind} required />
          </div>
          <TextArea
            label="What people will do"
            name="summary"
            defaultValue={details.summary}
            hint="One or two sentences. They stand at the top of the page and in the search."
            maxLength={300}
          />
          <div className="tablet:max-w-88">
            <CoverField
              coverKey={details.coverKey}
              picture={pictures.find(({ id }) => String(id) === details.coverId)}
              suggest={['website-color', 'hackathon-color', 'talk-color', 'games-color']}
            />
          </div>
        </Box>
        <Box title="More about it" data-tour="event-text">
          <Writer label="Text" name="blocks" blocks={blocks} pictures={pictures} />
        </Box>
        <Box title="Schedule">
          <p className="type-body-md text-muted">
            What happens when. The page puts the lines in order of time.
          </p>
          <ScheduleFields steps={details.schedule} days={daysOf(now.date, now.lastDay)} />
        </Box>
        {save}
      </div>
      <Box title="How it looks" data-tour="event-look" className="desktop:sticky desktop:top-6">
        <Look details={now} pictures={pictures} />
      </Box>
    </div>
  )
}

function Look({ details, pictures }: { details: Details; pictures: SitePicture[] }) {
  const {
    title,
    slug,
    kind,
    place,
    date,
    starts,
    ends,
    lastDay = date,
    coverKey,
    coverId,
  } = details
  if (!title || !date || !starts || !ends) {
    return (
      <p className="type-body-md text-muted">
        Write a title and choose the date and the times. Then the card for the list of events shows
        here.
      </p>
    )
  }
  return (
    <div inert>
      <EventCard
        event={{
          slug,
          title,
          kind: kind as EventKind,
          place,
          startsAt: fromNepalInput(date, starts),
          endsAt: fromNepalInput(lastDay, ends),
          cover: pictures.find(({ id }) => String(id) === coverId) ?? drawnCover(coverKey),
        }}
      />
    </div>
  )
}
