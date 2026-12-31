'use client'

import type { Route } from 'next'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { Alert } from '@/components/alert'
import { ButtonLink } from '@/components/button'
import { Checkbox, ChipGroup } from '@/components/choice'
import { CopyButton } from '@/components/copy-button'
import { Field, TextArea } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { Icon } from '@/components/icon'
import { pages } from '@/components/layout/nav'
import { ExternalLink, TextLink } from '@/components/link'
import { NewsTick } from '@/features/contacts/news-tick'
import {
  registrationChanges,
  registrationState,
  signUpCloses,
  type RegistrationState,
} from '@/features/events/event'
import { takeFocus } from '@/features/site/sent'
import { formatMoment } from '@/lib/time'
import { useNow } from '@/lib/use-now'
import { registerTeam } from './actions'
import { arenaNames, type ArenaEvent, type Team } from './arena'
import { canRegister } from './registration'
import { rememberTeam } from './use-team'
import { count, list } from './words'

type Props = {
  arenas: ArenaEvent[]
  /** The off switch of the whole site. */
  isOn: boolean
  madeAt: number
}

/** The arena in the address, such as `?event=ctf`, is chosen from the start. */
export function RegisterWithAddress(props: Props) {
  return <RegisterScreen {...props} wanted={useSearchParams().get('event')} />
}

/** A new `key` empties the page for the next team at this computer. The code must not stand there for them. */
export function RegisterScreen(props: Props & { wanted?: string | null }) {
  return <Screen key={useRouter().bfcacheId} {...props} />
}

function Screen({ arenas, isOn, madeAt, wanted }: Props & { wanted?: string | null }) {
  const now = useNow(madeAt, arenas.flatMap(registrationChanges))
  const [done, setDone] = useState<{ code: string; team: Team } | null>(null)
  const [picked, setPicked] = useState<string>()

  if (done) return <Registered {...done} isByCommits={arenas[0]?.isByCommits} />

  const states = arenas.map((event) => ({ event, state: registrationState(event, now) }))
  const open = isOn
    ? states.flatMap(({ event, state }) =>
        canRegister(state) && event.registration.way === 'form' ? [event] : [],
      )
    : []
  const others = states.filter(
    ({ event, state }) => !open.includes(event) && !(isOn && canRegister(state)),
  )
  const own = arenas.find(({ isOwn }) => isOwn)
  const first = open.find(({ arena }) => arena === wanted) ?? open[0]
  const chosen = open.find(({ slug }) => slug === picked) ?? first

  const google = states.map(({ event: { arena, registration }, state }) => {
    const { way, googleFormUrl } = registration
    if (!isOn || !canRegister(state) || way !== 'google' || !googleFormUrl) return null
    return (
      <ExternalLink key={arena} href={googleFormUrl}>
        Register for {arenaNames[arena]} with a Google Form
      </ExternalLink>
    )
  })

  if (!chosen && google.some(Boolean)) {
    return (
      <>
        <h2 className="type-heading-xl">Use the form of the event</h2>
        {google}
      </>
    )
  }
  if (!chosen) {
    return (
      <div className="grid grid-cols-1 justify-items-start gap-4">
        <h2 className="type-heading-xl">Registration is not open</h2>
        {isOn ? (
          <ul className="grid grid-cols-1 gap-2 type-body-lg text-muted">
            {others.map(({ event, state }) => (
              <li key={event.arena}>{whyNot(event, state)}</li>
            ))}
            {arenas.length === 0 && <li>The next Dristi has no dates yet.</li>}
          </ul>
        ) : (
          <p className="type-body-lg text-muted">
            We take no teams at the moment. Look again soon.
          </p>
        )}
        <ButtonLink
          href={own ? (`/events/${own.slug}` as Route) : pages.dristi.href}
          prefetch={false}
          iconAfter="arrow-forward"
        >
          {own ? 'Back to the event' : 'Back to Dristi'}
        </ButtonLink>
      </div>
    )
  }

  const { registration, teamSize, slug } = chosen
  const { seatLimit, seatsTaken } = registration
  const missed = others.find(({ event }) => event.arena === wanted)
  return (
    <>
      {missed && (
        <Alert title={whyNot(missed.event, missed.state)}>
          You can register for {list(open.map(({ arena }) => arenaNames[arena]))}.
        </Alert>
      )}
      <Form
        action={registerTeam}
        onDone={(answer) => {
          rememberTeam(answer.team)
          setDone(answer)
        }}
        requestId
        extra={{ ...(own && { event: own.slug }), ...(teamSize <= 1 && { others: '' }) }}
        submit="Register"
        submitIcon="arrow-forward"
      >
        <div className="grid grid-cols-1 gap-2">
          {!own && (
            <ChipGroup
              single
              label="Event"
              name="event"
              options={open.map((event) => ({ value: event.slug, label: arenaNames[event.arena] }))}
              defaultValue={chosen.slug}
              onChange={setPicked}
              required
            />
          )}
          <p className="type-body-sm text-muted">
            Closes {formatMoment(new Date(signUpCloses(chosen)).toISOString())}
            {seatLimit !== null && `. ${count(seatLimit - seatsTaken, 'place')} left`}
          </p>
        </div>
        <Field
          label="Team name"
          name="team"
          placeholder="The name on the board"
          hint="Everyone can see this name."
          autoComplete="off"
          maxLength={40}
          required
        />
        <Field
          label="Team leader’s name"
          name="name"
          placeholder="As on your college ID"
          autoComplete="name"
          maxLength={80}
          required
        />
        <Field
          label="Team leader’s college email"
          name="email"
          type="email"
          placeholder="name@college.edu"
          hint="We write here only about this event, unless you tick the box for news."
          autoComplete="email"
          maxLength={254}
          required
        />
        {teamSize > 1 && (
          <TextArea
            label="Who else is in the team?"
            name="others"
            placeholder="One name on each line"
            hint={`Up to ${count(teamSize - 1, 'more person', 'more people')}. Leave it empty to ${own ? 'take part' : 'play'} alone.`}
          />
        )}
        <Checkbox
          name="rules"
          label={
            <>
              We have read the{' '}
              <TextLink
                look="inline"
                href={`/events/${slug}` as Route}
                prefetch={false}
                target="_blank"
              >
                rules<span className="sr-only"> (opens in a new tab)</span>
              </TextLink>
            </>
          }
          required
        />
        <NewsTick />
        <HumanCheck />
      </Form>
      {google}
    </>
  )
}

function whyNot({ arena, registration }: ArenaEvent, state: RegistrationState) {
  const name = arenaNames[arena]
  if (state === 'opens-later' && registration.opensAt) {
    return `${name}: opens ${formatMoment(registration.opensAt)}`
  }
  if (state === 'full') return `${name}: all places are taken`
  if (state === 'none') return `${name}: you do not have to register`
  return `${name}: registration is closed`
}

function Registered({
  code,
  team,
  isByCommits,
}: {
  code: string
  team: Team
  isByCommits?: boolean
}) {
  return (
    <div className="grid grid-cols-1 justify-items-start gap-4 tablet:py-6">
      <Icon name="check-circle" className="size-16 text-accent" />
      <h2 ref={takeFocus} tabIndex={-1} className="type-heading-xl outline-none">
        Your team is in
      </h2>
      <div
        data-theme="light"
        className="flex w-full items-end justify-between gap-2 bg-brand px-[min(1.5rem,5vw)] py-4 text-on-brand"
      >
        <div className="min-w-0">
          <p className="type-label-md wrap-anywhere">Team code of {team.name}</p>
          <p className="type-heading-lg tabular-nums wrap-anywhere">{code}</p>
        </div>
        <CopyButton text={code} label="Copy the team code" size="lg" />
      </div>
      <p className="type-body-lg text-muted">
        We show this code only once. Copy it now and give it to your team. It shows your place on
        the board{team.arena === 'ctf' && ' and sends your flags'}
        {isByCommits && ' and adds your repository when the hackathon starts'}. This device
        remembers it.
      </p>
      <ButtonLink href={team.board} iconAfter="arrow-forward">
        See the board
      </ButtonLink>
    </div>
  )
}
