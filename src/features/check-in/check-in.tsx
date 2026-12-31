'use client'

import type { Route } from 'next'
import { useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { Yak, type YakPose } from '@/components/art/yak'
import { Button, ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { Row, Rows } from '@/components/dashboard/row'
import { TextLink } from '@/components/link'
import { SearchField } from '@/components/search-field'
import { eventPart } from '@/features/events/event-head'
import { takeFocus } from '@/features/site/sent'
import { amount, formatTime } from '@/lib/time'
import { atTheDoor, hasSameName, isTicketCode, keyOf, named, sameNames, type Guest } from './guest'
import { Scanner } from './scanner'
import { useCheckIn } from './use-check-in'

type Answer =
  /** `scan` is the one that this phone made. */
  | { result: 'scanned'; key: string; scan: string }
  | { result: 'before'; key: string }
  /** Ours, but nobody on this list. */
  | { result: 'unknown' }
  | { result: 'other-code' }
type Shown = 'in' | 'saved' | 'before' | 'unknown' | 'other-code'

const atFirst = 20

export function CheckIn({ event, endsAt }: { event: number; endsAt: string }) {
  const door = useCheckIn({ event, endsAt })
  const [answer, setAnswer] = useState<Answer | null>(null)
  const { guests } = door
  const here = guests?.filter(({ at }) => at).length ?? 0
  const count = guests ? `${here} of ${guests.length} are here` : ''

  async function letIn(key: string) {
    if (door.find(key)?.at) return setAnswer({ result: 'before', key })
    const scan = await door.checkIn(key)
    navigator.vibrate?.(80)
    setAnswer({ result: 'scanned', key, scan })
  }

  async function scanned(text: string) {
    if (!isTicketCode(text)) return setAnswer({ result: 'other-code' })
    const key = await keyOf(text)
    // This person may have signed up a minute ago.
    const isNewest = !door.find(key) && (await door.sync())
    if (isNewest && !door.find(key)) return setAnswer({ result: 'unknown' })
    // Without the newest list nobody can say that a code of ours is wrong, so it waits on this phone.
    await letIn(key)
  }

  const next = () => setAnswer(null)
  const guest = answer && 'key' in answer ? door.find(answer.key) : undefined

  /** The answer of the site can say later that another phone was first, or that there is no seat. */
  function shownFor(answer: Answer): Shown {
    if (answer.result !== 'scanned') return answer.result
    if (guest) return guest.scan && guest.scan !== answer.scan ? 'before' : 'in'
    if (door.isWaiting(answer.scan)) return 'saved'
    return guests ? 'unknown' : 'in'
  }
  const shown = answer && shownFor(answer)

  return (
    <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[37fr_30fr]">
      <div className="min-w-0">
        <Scanner paused={answer !== null} onCode={(text) => void scanned(text)} />
        {answer && shown && (
          <AnswerPanel
            key={`${shown} ${JSON.stringify(answer)}`}
            {...words(shown, guest, count, door.isOffline)}
          >
            <Button onClick={next}>Next person</Button>
            {answer.result === 'scanned' && (shown === 'in' || shown === 'saved') && (
              <Button
                variant="secondary"
                onClick={() => {
                  void door.undo(answer)
                  next()
                }}
              >
                Undo
              </Button>
            )}
            {shown === 'unknown' && (
              <ButtonLink href={eventPart(event, 'people')} variant="secondary">
                Add a person
              </ButtonLink>
            )}
          </AnswerPanel>
        )}
      </div>
      <Box title={count || 'People'} data-tour="door-list">
        <State event={event} door={door} />
        {guests && (
          <Names
            guests={guests}
            onCheckIn={(key) => void letIn(key)}
            onUndo={(guest) => {
              void door.undo(guest)
              next()
            }}
          />
        )}
        {!guests && !door.isOffline && !door.refusal && <p role="status">Loading the list.</p>}
        <p className="type-body-sm text-muted">
          {door.isOver
            ? 'The event is over. Open the dashboard once on every phone that scanned, so the names are erased there.'
            : 'Works without internet too. It saves when you are back online. After the event it shows no names without internet.'}
        </p>
      </Box>
    </div>
  )
}

function words(
  shown: Shown,
  guest: Guest | undefined,
  count: string,
  isOffline: boolean,
): Omit<Panel, 'children'> {
  const name = guest?.name ?? 'This person'
  switch (shown) {
    case 'in':
      return { tone: 'good', pose: 'happy', title: `${name} is in`, text: count }
    case 'saved':
      return {
        pose: 'thinking',
        title: 'Saved, but not checked yet',
        text: `This code is not on this phone. We check it when ${isOffline ? 'you are online' : 'the list is up to date'}.`,
      }
    case 'before':
      return {
        pose: 'surprised',
        title: `${name} is already here`,
        text: guest?.at ? `Came at ${formatTime(guest.at)}` : count,
      }
    case 'unknown':
      return {
        pose: 'thinking',
        title: 'This code is not on the list',
        text: 'They gave their seat back, or the code is for another event. Look for the name in the list.',
      }
    case 'other-code':
      return {
        pose: 'thinking',
        title: 'This is not our code',
        text: 'Ask for the QR code in the email from us, or find the name in the list.',
      }
  }
}

type Panel = {
  tone?: 'good'
  pose: YakPose
  title: string
  text: string
  children: ReactNode
}

function AnswerPanel({ tone, pose, title, text, children }: Panel) {
  return (
    <section
      data-theme="light"
      className={`grid min-w-0 grid-cols-1 justify-items-center gap-4 p-[min(3rem,7.5vw)] text-center ${tone ? 'bg-brand text-on-brand' : 'bg-warning text-default'}`}
    >
      <Yak pose={pose} className="w-[min(10rem,100%)]" />
      <h2 ref={takeFocus} tabIndex={-1} className="type-heading-lg wrap-anywhere outline-none">
        {title}
      </h2>
      <p className="type-body-lg">{text}</p>
      <div className="flex flex-wrap justify-center gap-2">{children}</div>
    </section>
  )
}

function State({ event, door }: { event: number; door: ReturnType<typeof useCheckIn> }) {
  const { waiting, isOffline, refusal, lost, canKeep } = door
  const wait = `${amount(waiting, 'check-in waits', 'check-ins wait')} on this phone`
  return (
    <>
      {lost.length > 0 && (
        <Alert tone="warning" title="Not saved" live onClose={door.clearLost}>
          {lost.join(', ')}: no seat at this event. If they are here, add them as a new person.
        </Alert>
      )}
      {refusal && (
        <Alert tone="danger" title={waiting > 0 ? wait : 'The list is not up to date'} live>
          {refusal.message}{' '}
          {refusal.problem === 'login' && (
            <TextLink
              look="inline"
              href={`/login?next=${encodeURIComponent(eventPart(event, 'check-in'))}` as Route}
            >
              Log in
            </TextLink>
          )}
          {refusal.problem === 'second_step' && (
            <TextLink
              look="inline"
              href={`/login/code?next=${encodeURIComponent(eventPart(event, 'check-in'))}` as Route}
            >
              Do the second step
            </TextLink>
          )}
          {refusal.problem === 'not_allowed' &&
            waiting > 0 &&
            'Somebody who runs events has to log in on this phone and open this page to send them.'}
        </Alert>
      )}
      <div role="status" className="empty:hidden">
        {isOffline && (
          <Alert tone="warning" title="No connection to the site">
            {waiting > 0 ? `${wait}. We send them` : 'Go on, we send everything'} when you are back
            online.
          </Alert>
        )}
      </div>
      {!canKeep && (
        <Alert tone="danger" title="This browser cannot keep check-ins" live>
          Do not close this page before you are online. A private window is often the reason.
        </Alert>
      )}
    </>
  )
}

function Names({
  guests,
  onCheckIn,
  onUndo,
}: {
  guests: Guest[]
  onCheckIn: (key: string) => void
  onUndo: (guest: Guest) => void
}) {
  const [search, setSearch] = useState('')
  const [all, setAll] = useState(false)
  if (guests.length === 0) return <p>Nobody has a seat yet.</p>
  const found = atTheDoor(named(guests, search))
  const shown = all ? found : found.slice(0, atFirst)
  const twice = sameNames(guests)
  return (
    <>
      <SearchField name="find" label="Find a name" onValue={setSearch} />
      <p role="status" className={found.length > 0 ? 'sr-only' : ''}>
        {search && (found.length > 0 ? amount(found.length, 'name') : 'Nobody has this name.')}
      </p>
      {shown.length > 0 && (
        <Rows>
          {shown.map((guest) => (
            <Row
              key={guest.key}
              icon={guest.at ? 'check-circle' : 'person'}
              title={guest.name}
              text={[
                guest.at ? `Came at ${formatTime(guest.at)}` : 'Not here yet',
                hasSameName(twice, guest) && 'more than one person has this name, ask for the code',
              ]
                .filter(Boolean)
                .join(', ')}
            >
              <Button
                variant="secondary"
                size="md"
                aria-label={guest.at ? `Undo ${guest.name}` : `Check in ${guest.name}`}
                onClick={() => (guest.at ? onUndo(guest) : onCheckIn(guest.key))}
              >
                {guest.at ? 'Undo' : 'Check in'}
              </Button>
            </Row>
          ))}
        </Rows>
      )}
      {found.length > shown.length && (
        <Button variant="ghost" size="md" onClick={() => setAll(true)}>
          Show all {found.length}
        </Button>
      )}
    </>
  )
}
