'use client'

import type { Route } from 'next'
import { useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { ButtonLink } from '@/components/button'
import { Checkbox, RadioGroup } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import { eventSteps } from '@/features/tour/steps/events'
import type { FormValues } from '@/lib/form-values'
import { formatTime, nepalDay } from '@/lib/time'
import { useEditing } from '@/lib/use-editing'
import { saveRegistration } from './actions'
import type { Registration } from './event'
import { EventHead, eventPart } from './event-head'

const ways = [
  { value: 'form', label: 'A form on our website' },
  { value: 'google', label: 'A Google Form' },
  { value: 'none', label: 'No sign-up needed' },
]

const names = {
  way: 'how people sign up',
  googleForm: 'link of the Google Form',
  opens: 'opening',
  closes: 'closing',
  seats: 'people at most',
  waitingList: 'waiting list',
}
type Values = {
  way: Registration['way']
  googleForm: string
  opens: string
  closes: string
  seats: string
  waitingList: boolean
}

const inputMoment = (at: string | null) =>
  at ? `${nepalDay(Date.parse(at))}T${formatTime(at)}` : ''

const toValues = (saved: Registration): Values => ({
  way: saved.way,
  googleForm: saved.googleFormUrl ?? '',
  opens: inputMoment(saved.opensAt),
  closes: inputMoment(saved.closesAt),
  seats: String(saved.seatLimit ?? ''),
  waitingList: saved.waitingList,
})

/** What a choice does not show keeps the value it has. */
const readValues =
  (before: Values) =>
  (typed: FormValues): Values => {
    const way = typed.way as Values['way']
    const text = (name: 'googleForm' | 'opens' | 'closes' | 'seats') => String(typed[name] ?? '')
    if (way === 'none') return { ...before, way }
    const when = { opens: text('opens'), closes: text('closes') }
    if (way === 'google') return { ...before, ...when, way, googleForm: text('googleForm') }
    return {
      ...before,
      ...when,
      way,
      seats: text('seats'),
      waitingList: Boolean(typed.waitingList),
    }
  }

export function RegistrationForm({
  event,
  registration,
  side,
}: {
  event: {
    id: number
    slug: string
    title: string
    text: string
    version: number
    isPublished: boolean
  }
  registration: Registration
  /** The boxes with what is true right now. */
  side: ReactNode
}) {
  const say = useToast()
  const loaded = toValues(registration)
  const { round, values, both, form, save } = useEditing({
    loaded,
    version: event.version,
    read: readValues(loaded),
  })

  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  async function send(typed: FormValues) {
    const answer = await save(typed, async (mine, version) => {
      const { way, googleForm, opens, closes, seats, waitingList } = mine
      const when = { ...(opens && { opens }), ...(closes && { closes }) }
      const about = { id: event.id, version }
      const answer = await saveRegistration(
        way === 'none'
          ? { ...about, way }
          : way === 'google'
            ? { ...about, ...when, way, googleForm }
            : { ...about, ...when, way, waitingList, ...(seats && { seats }) },
      )
      if (!answer.ok) return answer
      const { registration: now, ...data } = answer.data
      return { ok: true, data: { ...data, current: toValues(now) } }
    })
    if (answer.ok && answer.data.saved) setLastSaved(typed)
    return answer
  }

  return (
    <Form
      key={round}
      action={send}
      onDone={({ saved }) => saved && say({ message: 'Saved' })}
      className="gap-5 tablet:gap-6 desktop:gap-8"
    >
      <EventHead
        id={event.id}
        title={event.title}
        text={event.text}
        current="registration"
        tour={eventSteps.registration}
      >
        {event.isPublished && (
          <ButtonLink
            href={`/events/${event.slug}` as Route}
            prefetch={false}
            variant="secondary"
            size="md"
          >
            See the page
          </ButtonLink>
        )}
        <SubmitButton size="md">Save</SubmitButton>
      </EventHead>
      {both && (
        <EditedTogether
          parts={both.map((part) => names[part])}
          theirs={eventPart(event.id, 'registration')}
        />
      )}
      <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
        <div ref={form} className="grid grid-cols-1 gap-6">
          <Fields
            values={values}
            taken={registration.way === 'form' ? registration.seatsTaken : 0}
          />
        </div>
        <div className="grid grid-cols-1 gap-6">{side}</div>
      </div>
      <LeaveGuard saved={lastSaved} hasMore={both !== null} />
    </Form>
  )
}

/** Hidden parts stay on the page, switched off, so a person who looks at another choice loses nothing. */
function Part({ shown, children }: { shown: boolean; children: ReactNode }) {
  return (
    <fieldset hidden={!shown} disabled={!shown} className="min-w-0">
      <div className="grid grid-cols-1 gap-4">{children}</div>
    </fieldset>
  )
}

function Fields({ values, taken }: { values: Values; taken: number }) {
  const [way, setWay] = useState(values.way)
  return (
    <>
      <Box title="How people sign up" data-tour="sign-up-way">
        <RadioGroup
          label="How people sign up"
          name="way"
          className="[&>legend]:sr-only"
          options={ways}
          defaultValue={values.way}
          onChange={(next) => setWay(next as Values['way'])}
        />
        <Part shown={way === 'google'}>
          <Field
            label="Google Form link"
            name="googleForm"
            type="url"
            defaultValue={values.googleForm}
            placeholder="https://forms.gle/your-form"
            hint="People open this from the event page."
            maxLength={500}
            required
          />
        </Part>
        {way !== 'form' && taken > 0 && (
          <Alert title={`${taken === 1 ? '1 person has' : `${taken} people have`} a seat already`}>
            They keep it, and they still get our emails about this event.
          </Alert>
        )}
      </Box>
      <Part shown={way !== 'none'}>
        <Box title="When it closes" data-tour="sign-up-times">
          <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
            <Field
              label="Opens"
              name="opens"
              type="datetime-local"
              defaultValue={values.opens}
              hint="Leave empty to open at once."
            />
            <Field
              label="Closes"
              name="closes"
              type="datetime-local"
              defaultValue={values.closes}
              hint="Leave empty to close when the event starts."
            />
          </div>
          <Part shown={way === 'form'}>
            <Field
              label="People at most"
              name="seats"
              type="number"
              min={Math.max(taken, 1)}
              max={5000}
              inputMode="numeric"
              defaultValue={values.seats}
              hint={
                taken > 0
                  ? `Leave empty for no limit. ${taken} ${taken === 1 ? 'seat is' : 'seats are'} taken.`
                  : 'Leave empty for no limit.'
              }
              className="tablet:max-w-1/2"
            />
            <Checkbox
              label="Start a waiting list when all seats are taken"
              name="waitingList"
              defaultChecked={values.waitingList}
              hint="If someone cancels, the next person gets the seat and an email. You do nothing."
            />
          </Part>
          {way === 'google' && (
            <Alert title="Set the same times in Google Forms">
              Then people with the direct link cannot send it late either. This website cannot count
              the answers, so set the limit of people there too.
            </Alert>
          )}
        </Box>
      </Part>
    </>
  )
}
