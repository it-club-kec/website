import { usualMessage } from '@/lib/certificates/words'
import { oneLine } from '@/lib/plain-text'
import {
  formatDay,
  formatMoment,
  formatShortDay,
  formatTime,
  formatTimes,
  nepal,
  nepalDay,
} from '@/lib/time'
import type { EmailIcon } from './icons'
import {
  type Calendar,
  compose,
  fit,
  groupEmail,
  type Note,
  type Part,
  type Picture,
} from './letter'
import { usualAnswers } from './usual-answers'

const button = (label: string, href: string, icon: EmailIcon): Part => ({
  button: label,
  href,
  icon,
})
const link = (label: string, href: string, icon: EmailIcon): Part => ({ link: label, href, icon })

type When = { startsAt: string; endsAt: string; place: string }
type Visit = When & {
  name: string
  title: string
  eventLink: string
  cancelLink: string
  /** The page with the code for the door. */
  ticketLink?: string
  calendar?: Calendar
  /** The drawing of the event, like `website-color`. */
  cover?: string
}

/** Most people here write their first name first. A single letter or a "Dr." is not a name. */
function firstName(name: string) {
  const whole = oneLine(name)
  if (whole === groupEmail.name) return whole
  const [first = ''] = whole.split(' ')
  return [...first].length < 3 || first.endsWith('.') ? whole : first
}
const hello = (name: string | undefined, words: string) =>
  name?.trim() ? `Hi ${firstName(name)},\n${words}` : `Hi,\n${words}`

/** Phones show about 44 letters of a subject. */
const about = (start: string, title: string, end = '') =>
  `${start}${fit(title, Math.max(12, 44 - start.length - end.length))}${end}`

const dateParts = new Intl.DateTimeFormat('en-GB', {
  timeZone: nepal,
  day: 'numeric',
  month: 'long',
  weekday: 'long',
})
function dayOf(at: string) {
  const parts = dateParts.formatToParts(new Date(at))
  const part = (type: string) => parts.find((found) => found.type === type)?.value ?? ''
  return { day: part('day'), month: part('month'), weekday: part('weekday') }
}
const inPlace = (place: string) => (place.trim() ? `, ${oneLine(place)}` : '')
const isOneDay = ({ startsAt, endsAt }: When) => formatDay(startsAt) === formatDay(endsAt)

function ticket(
  visit: Visit | ForGroup,
  type: 'seat' | 'waiting' | 'today',
  nameLabel = 'Seat for',
): Part {
  const { title, place, startsAt, endsAt, name, cover } = visit
  const { day, month, weekday } = dayOf(startsAt)
  const start = formatTime(startsAt)
  const until = isOneDay(visit) ? formatTime(endsAt) : formatMoment(endsAt)
  const isToday = type === 'today'
  return {
    ticket: {
      big: isToday ? start : day,
      beside: isToday ? ['Today', weekday] : [month, weekday],
      time: isToday ? `Until ${until}` : `${start} ${isOneDay(visit) ? 'to' : 'until'} ${until}`,
      title,
      facts: [
        ...(place.trim() ? [['Place', place] as [string, string]] : []),
        [type === 'waiting' ? 'In line' : nameLabel, name],
      ],
      cover,
      isWaiting: type === 'waiting',
    },
  }
}

const whenAndWhere = ({ place, startsAt, endsAt }: When): [string, string][] => [
  [
    'Date',
    `${dayOf(startsAt).weekday}, ${isOneDay({ place, startsAt, endsAt }) ? formatDay(startsAt) : formatMoment(startsAt)}`,
  ],
  isOneDay({ place, startsAt, endsAt })
    ? ['Time', formatTimes(startsAt, endsAt)]
    : ['Until', formatMoment(endsAt)],
  ...(place.trim() ? [['Place', place] as [string, string]] : []),
]

const signedUp = 'You get this email because this address signed up for the event.'
const giveBack = `${signedUp} If that was not you, use the link above to give the seat back.`

/** The way in, then the calendar, then the way out. */
const seatParts = (visit: Visit): Part[] => [
  ...(visit.ticketLink
    ? [
        button('Show my QR code', visit.ticketLink, 'qr-code-2'),
        link('See the event', visit.eventLink, 'event'),
      ]
    : [button('See the event', visit.eventLink, 'event')]),
  ...(visit.calendar ? [{ calendar: visit.calendar, title: 'Put it in your calendar' }] : []),
  'Can’t make it? Give your seat back, so someone who is waiting can have it.',
  link('Give my seat back', visit.cancelLink, 'logout'),
]
const atTheDoor = ({ ticketLink, stopLink }: Pick<Visit, 'ticketLink'> & { stopLink?: string }) =>
  ticketLink
    ? 'At the door, show us your QR code.'
    : stopLink
      ? 'At the door, show the QR code from your first email, or say your name.'
      : 'At the door, just say your name.'

/** One email to a group. It holds nothing that belongs to one person, so no QR code and no link to leave. */
type ForGroup = Omit<Visit, 'cancelLink' | 'ticketLink'> & {
  cancelLink?: undefined
  ticketLink?: undefined
  stopLink: string
}
const wayOut = (label: string, href?: string): Part =>
  href
    ? link(label, href, 'logout')
    : { quiet: 'To give it back, use the link in the email you got when you signed up.' }

export const seatSaved = (visit: Visit) =>
  compose({
    subject: about('You’re in: ', visit.title),
    preview: `${formatShortDay(visit.startsAt)} at ${formatTime(visit.startsAt)}${inPlace(visit.place)}. ${atTheDoor(visit)}`,
    title: 'You’re in.',
    icon: 'confirmation-number',
    parts: [
      hello(visit.name, `Your seat is saved. ${atTheDoor(visit)}`),
      ticket(visit, 'seat'),
      ...seatParts(visit),
      { yak: 'The yak is counting the days.' },
    ],
    why: giveBack,
  })

export const onWaitingList = (visit: Visit) =>
  compose({
    subject: about('On the list: ', visit.title),
    preview: 'All seats are taken right now. If one opens, it can be yours.',
    title: 'You’re on the list.',
    icon: 'schedule',
    parts: [
      hello(
        visit.name,
        'You are on the waiting list. All seats are taken right now. When one opens, the next person in line gets it, and we email you as soon as it is your turn.',
      ),
      ticket(visit, 'waiting'),
      button('See the event', visit.eventLink, 'event'),
      'Changed your mind? That’s fine too.',
      link('Leave the waiting list', visit.cancelLink, 'logout'),
      { yak: 'The yak is holding your place in line.' },
    ],
    why: `${signedUp} If that was not you, use the link above to leave the list.`,
  })

export const seatFree = (visit: Visit) =>
  compose({
    subject: about('It’s yours: ', visit.title),
    preview: `A seat opened, and you were next in line. See you on ${formatShortDay(visit.startsAt)}.`,
    title: 'It’s yours.',
    icon: 'star',
    parts: [
      hello(
        visit.name,
        `A seat opened, and you were next in line. Now it is saved for you. ${atTheDoor(visit)}`,
      ),
      ticket(visit, 'seat'),
      ...seatParts(visit),
      { yak: 'Good things come to those who wait in line.' },
    ],
    why: giveBack,
  })

const plan = (when: When) => {
  const time = isOneDay(when)
    ? `${formatShortDay(when.startsAt)}, ${formatTimes(when.startsAt, when.endsAt)}`
    : formatTimes(when.startsAt, when.endsAt)
  return `${dayOf(when.startsAt).weekday}, ${time}${when.place.trim() ? `\n${oneLine(when.place)}` : ''}`
}

/** Without `before` nobody knows what is new, so the words stay general. */
function whatIsNew({ startsAt, endsAt, place, before }: When & { before?: When }) {
  if (!before) return 'plan'
  const isNewTime = [startsAt, endsAt].some(
    (at, index) => Date.parse(at) !== Date.parse([before.startsAt, before.endsAt][index] ?? ''),
  )
  const isNewPlace = oneLine(place) !== oneLine(before.place)
  if (isNewTime && isNewPlace) return 'time and place'
  return isNewTime ? 'time' : isNewPlace ? 'place' : 'plan'
}

type Changed = (
  | (Visit & { waiting: boolean; stopLink?: undefined })
  /** A group holds people with a seat and people in line. */
  | (ForGroup & { waiting?: undefined })
) & { before?: When; from?: string }
export const eventChanged = (visit: Changed) => {
  const { waiting, before, calendar, title } = visit
  const isNew = whatIsNew(visit)
  const isForAll = visit.stopLink !== undefined
  const still = isForAll
    ? 'Your place is still yours'
    : waiting
      ? 'You are still on the waiting list'
      : 'Your seat is still yours'
  return compose({
    subject: about(before ? `New ${isNew}: ` : 'Changed: ', title),
    preview: `Now ${formatMoment(visit.startsAt)}${inPlace(visit.place)}. ${still}.`,
    title: isForAll || waiting ? `New ${isNew} for this event.` : `New ${isNew}, same seat.`,
    icon: 'calendar-month',
    parts: [
      { change: { before: before && plan(before), now: plan(visit) } },
      hello(
        visit.name,
        `We had to change “${oneLine(title)}”. ${still}, and there is nothing you need to do.`,
      ),
      button('See the event', visit.eventLink, 'event'),
      ...(calendar && !waiting ? [{ calendar, title: 'Update your calendar' }] : []),
      ...(waiting
        ? [wayOut('Leave the waiting list', visit.cancelLink)]
        : [
            `The new plan does not work for you? Give your ${isForAll ? 'place' : 'seat'} back, so someone else can come.`,
            wayOut('Give my seat back', visit.cancelLink),
          ]),
      { signed: visit.from ?? '' },
    ],
    why: waiting || isForAll ? signedUp : giveBack,
    stopLink: visit.stopLink,
  })
}

type Cancelled = When & {
  name: string
  title: string
  /** From staff, in their words. */
  reason?: string
  eventsLink: string
  from?: string
  stopLink?: string
}
export const eventCancelled = (event: Cancelled) => {
  const { name, title, reason, eventsLink, from, stopLink, ...when } = event
  return compose({
    stopLink,
    subject: about('Cancelled: ', title),
    preview: `It does not take place on ${formatShortDay(when.startsAt)}. We are sorry.`,
    title: 'This event is cancelled.',
    icon: 'event',
    parts: [
      { change: { before: plan(when), now: 'Cancelled', isCalm: true } },
      hello(name, `We are sorry. “${oneLine(title)}” does not take place.`),
      ...(reason?.trim() ? [reason] : []),
      'There is nothing you need to do. If it is in your calendar, please delete it there.',
      button('See other events', eventsLink, 'calendar-month'),
      { signed: from ?? '' },
    ],
    why: signedUp,
  })
}

type Reminder = (Visit | ForGroup) & {
  /**
   * The moment it goes out. Only then the email says "tomorrow" or "today". Leave it out when the
   * email can wait for the next day's limit, and it says the date.
   */
  now?: number
}
export const reminder = ({ now, ...visit }: Reminder) => {
  const { title, startsAt, place, ticketLink } = visit
  const stopLink = 'stopLink' in visit ? visit.stopLink : undefined
  const start = Date.parse(startsAt)
  const days =
    now === undefined
      ? undefined
      : Math.round((Date.parse(nepalDay(start)) - Date.parse(nepalDay(now))) / 86_400_000)
  const time = formatTime(startsAt)
  const where = `${oneLine(place) || 'See you there'}, ${isOneDay(visit) ? 'until' : 'from'} ${isOneDay(visit) ? formatTime(visit.endsAt) : time}.`
  const door = atTheDoor(visit)
  const words =
    days === 0
      ? {
          subject: about(`Today, ${time}: `, title),
          preview: `${where} Your seat is waiting for you.`,
          title: 'It’s today.',
          text: `We start at ${time}. Your seat is waiting for you. ${door}`,
          yak: 'The yak is already at the door.',
        }
      : days === 1
        ? {
            subject: about(`Tomorrow, ${time}: `, title),
            preview: `${where} ${door}`,
            title: 'See you tomorrow.',
            text: `It is almost time. ${door}`,
            yak: 'The yak goes to bed early tonight.',
          }
        : {
            subject: days
              ? about(`In ${days} days: `, title)
              : about('Reminder: ', title, `, ${formatMoment(startsAt)}`),
            preview: `${dayOf(startsAt).weekday} at ${time}${inPlace(place)}. Your seat is waiting for you.`,
            title: days ? `${days} days to go.` : 'See you soon.',
            text: 'Your seat is waiting for you. If your plans changed, give it back now, so someone else can come.',
            yak: 'The yak has started to pack.',
          }
  return compose({
    subject: words.subject,
    preview: words.preview,
    title: words.title,
    icon: 'notifications',
    parts: [
      hello(visit.name, words.text),
      ticket(visit, days === 0 ? 'today' : 'seat'),
      ...(ticketLink
        ? [
            button('Show my QR code', ticketLink, 'qr-code-2'),
            link('See the event', visit.eventLink, 'event'),
          ]
        : [button('See the event', visit.eventLink, 'event')]),
      wayOut('Give my seat back', visit.cancelLink),
      { yak: words.yak },
    ],
    why: stopLink ? signedUp : giveBack,
    stopLink,
  })
}

type EventLetter = {
  name: string
  title: string
  subject: string
  body: string
  /** Left out when the event is over or not on the website. */
  links?: { event: string; cancel?: string }
  when?: When
  cover?: string
  from?: string
  stopLink?: string
}
/** The words are of staff. */
export const eventLetter = (letter: EventLetter) => {
  const { name, title, subject, body, links, when, cover, from, stopLink } = letter
  return compose({
    subject,
    preview: `News about ${oneLine(title)}${when ? `, ${formatMoment(when.startsAt)}` : ''}.`,
    title: subject,
    cover,
    parts: [
      hello(name, body),
      ...(when ? [{ facts: [['Event', title], ...whenAndWhere(when)] as [string, string][] }] : []),
      ...(links ? [button('See the event', links.event, 'event')] : []),
      ...(links?.cancel ? [link('Give my place back', links.cancel, 'logout')] : []),
      { signed: from ?? '' },
    ],
    why: `You get this email because you signed up for “${oneLine(title)}”.`,
    stopLink,
  })
}

type Feedback = {
  name: string
  title: string
  feedbackLink: string
  photosLink?: string
  photos?: Picture[]
  stopLink?: string
}
export const howWasIt = (event: Feedback) => {
  const { name, feedbackLink, photosLink, photos, stopLink } = event
  const title = oneLine(event.title)
  return compose({
    subject: photosLink ? 'How was it? The photos are here' : about('How was it? ', title),
    preview: photosLink
      ? `Look back at ${fit(title, 40)}, and tell us how it went.`
      : 'One quick pick and two questions, and we do not ask for your name.',
    title: 'How was it?',
    icon: 'star',
    photos,
    parts: [
      hello(
        name,
        `Thank you for coming to “${title}”. Tell us how it went. One quick pick and two questions, and we do not ask for your name.`,
      ),
      button('Tell us how it was', feedbackLink, 'star'),
      ...(photosLink ? [link('See the photos', photosLink, 'image')] : []),
      { yak: 'The yak gave it five out of five. It always does.' },
    ],
    why: signedUp,
    stopLink,
  })
}

const saidYes = 'You get this email because you said yes to news about events and hackathons.'

type Invitation = When & {
  name?: string
  title: string
  /** What happens there, in the words of staff. */
  words: string
  eventLink: string
  stopLink: string
  cover?: string
}
export const eventInvitation = (event: Invitation) =>
  compose({
    subject: about('You’re invited: ', event.title),
    preview: `${formatShortDay(event.startsAt)} at ${formatTime(event.startsAt)}${inPlace(event.place)}. Come and join us.`,
    title: event.title,
    cover: event.cover,
    parts: [
      hello(event.name, event.words),
      { facts: whenAndWhere(event) },
      button('Save my seat', event.eventLink, 'confirmation-number'),
      { yak: 'The yak will be there too.' },
    ],
    why: saidYes,
    stopLink: event.stopLink,
  })

/** `title` says the edition, like "Dristi 4.0". */
export const hackathonInvitation = (event: Omit<Invitation, 'cover'> & { teams?: string }) =>
  compose({
    look: 'dristi',
    sender: event.title,
    subject: about('Meet ', event.title),
    preview: `Bring a team and an idea. We start on ${formatShortDay(event.startsAt)} at ${formatTime(event.startsAt)}.`,
    title: `Meet ${oneLine(event.title)}.`,
    parts: [
      hello(event.name, event.words),
      {
        facts: [
          ...whenAndWhere(event),
          ...(event.teams ? [['Teams', event.teams] as [string, string]] : []),
        ],
      },
      button('Register my team', event.eventLink, 'group'),
      { quiet: 'The eye is open. Come and see.' },
    ],
    why: saidYes,
    stopLink: event.stopLink,
  })

type Team = When & {
  name: string
  team: string
  title: string
  dristiLink: string
  calendar?: Calendar
}
export const teamRegistered = ({ name, team, title, dristiLink, calendar, ...when }: Team) =>
  compose({
    look: 'dristi',
    sender: title,
    subject: about('Your team is in: ', title),
    preview: `${fit(team, 40)} has a place. Here is what comes next.`,
    title: 'Your team is in.',
    parts: [
      hello(name, `${oneLine(team)} is registered for ${oneLine(title)}. Now comes the fun part.`),
      ticket({ ...when, name: team, title, eventLink: '', cancelLink: '' }, 'seat', 'Team'),
      {
        steps: [
          [
            'Keep your team code safe',
            'You saw it when you registered. Share it with your team and nobody else.',
          ],
          ['Plan it together', 'Decide who does what before the day.'],
          ['Come on time', 'Bring what you need, like a laptop and its charger.'],
        ],
      },
      button('Open Dristi', dristiLink, 'visibility'),
      ...(calendar ? [{ calendar, title: 'Put it in your calendar' }] : []),
      { quiet: 'The eye is on you. In a good way.' },
    ],
    why: 'You get this email because this address registered a team for Dristi. If that was not you, write to us on the website.',
  })

export const joiningOpen = ({ joinLink, leaveLink }: { joinLink: string; leaveLink: string }) =>
  compose({
    subject: 'You can join the club now',
    preview: 'The form takes two minutes, and beginners are welcome.',
    title: 'Joining is open.',
    cover: 'welcome-day-color',
    parts: [
      'Hi,\nYou asked us to tell you, so here we are. Come and build with us. The form takes two minutes, and beginners are welcome.',
      button('Join the club', joinLink, 'person-add'),
      link('Delete my email from the list', leaveLink, 'close'),
      { yak: 'The yak kept a place for you by the window.' },
    ],
    why: 'You asked us to tell you once. We will not write about this again.',
  })

/** Holds nothing that was typed: a stranger may have used this address. */
export const newsAgain = ({ yesLink }: { yesLink: string }) =>
  compose({
    subject: 'Do you want our news again?',
    preview: 'Nothing changes before you press the button.',
    title: 'News again?',
    icon: 'campaign',
    parts: [
      'Hi,\nSomebody ticked the box for news about our events with this address. You left our list before, so we ask first.',
      button('Yes, I want news again', yesLink, 'campaign'),
      'The button works for 30 days. If this was not you, do nothing and you will hear no news from us.',
    ],
    why: 'Somebody typed this address in a form on our site.',
  })

/** What staff wrote has its own hello. */
const ownWords = (reply: string, name: string, usual: string) =>
  reply.trim() && reply.trim() !== usual ? reply : hello(name, usual)

type JoinAnswer = {
  name: string
  reply: string
  discordLink: string
  eventsLink: string
  from?: string
}
const wantsToJoin = 'You get this email because you asked to join the club.'

export const joinAccepted = ({ name, reply, discordLink, from }: JoinAnswer) =>
  compose({
    look: 'moment',
    yak: 'hello',
    subject: 'Welcome to KEC IT Club',
    preview: 'You are one of us now. Here is how to start.',
    title: 'Welcome.',
    line: `You’re one of us now, ${firstName(name)}.`,
    parts: [
      ownWords(reply, name, usualAnswers.accepted),
      ...(from ? [{ signed: from }] : []),
      {
        steps: [
          ['Join our Discord', 'We share meetings and projects there.'],
          ['Say hello', 'One line about you is plenty.'],
          ['Come to an event', 'Beginners are welcome.'],
        ],
      },
      button('Join our Discord', discordLink, 'chat'),
      { yak: 'The yak waved first.' },
    ],
    why: wantsToJoin,
  })

export const joinDeclined = ({ name, reply, eventsLink, from }: JoinAnswer) =>
  compose({
    subject: 'About joining KEC IT Club',
    preview: 'Thank you for asking. This is our answer.',
    title: 'Not this time.',
    icon: 'mail',
    parts: [
      ownWords(reply, name, usualAnswers.declined),
      button('See our events', eventsLink, 'calendar-month'),
      { signed: from ?? '' },
    ],
    why: wantsToJoin,
  })

type Answer = {
  /** What staff wrote. It has its own hello. */
  reply: string
  message?: string
  from?: string
  contactLink?: string
}
export const messageReply = ({ reply, message, from, contactLink }: Answer) =>
  compose({
    subject: 'Our answer to your message',
    preview: 'Thank you for writing to KEC IT Club. Here is our answer.',
    title: 'Thank you for writing.',
    icon: 'chat',
    parts: [
      reply,
      { signed: from ?? '' },
      ...(message?.trim() ? [{ quote: message, label: 'You wrote' }] : []),
      ...(contactLink ? [link('Write to us again', contactLink, 'mail')] : []),
    ],
    why: 'You get this email because you wrote to us on our website.',
  })

type Certificate = {
  name: string
  /** Like "Certificate of participation". */
  kind: string
  /** The event and its date, as the certificate says it. */
  event: string
  number: string
  link: string
  /** Words of the club for this group, in place of the usual ones. */
  subject?: string
  message?: string
}
export const certificateReady = (certificate: Certificate) => {
  const { name, kind, event, number, link, subject, message } = certificate
  return compose({
    look: 'moment',
    yak: 'proud',
    subject: subject || 'Your certificate is ready',
    preview: `${fit(event, 40)}, with your name on it. Open it and keep it.`,
    title: 'You did it.',
    line: `This one has your name on it, ${firstName(name)}.`,
    parts: [
      { certificate: { kind, name, event, number } },
      message || usualMessage,
      button('Open my certificate', link, 'workspace-premium'),
      {
        quiet: 'Anyone can check on our website that it is real. All they need is its number.',
        icon: 'security',
      },
      { yak: 'The yak hung a copy on the wall.' },
    ],
    why: 'You get this email because the club made a certificate for you.',
  })
}

type Text = { name: string; title: string; link: string }
export const articleLive = ({
  name,
  title,
  link,
  kind = 'article',
}: Text & { kind?: 'article' | 'guide' }) =>
  compose({
    look: 'moment',
    yak: 'happy',
    subject: `Your ${kind} is live`,
    preview: `“${fit(title, 40)}” is on our website, with your name on it.`,
    title: 'It’s live.',
    line: `“${fit(title, 60)}” is out there.`,
    parts: [
      hello(
        name,
        `Your ${kind} is on our website, with your name on it. Someone will learn something because you wrote it down.`,
      ),
      button(`Read my ${kind}`, link, 'menu-book'),
      'Now share it with the people who helped you.',
      { yak: 'The yak has read it twice.' },
    ],
    why: `You get this email because you wrote this ${kind}.`,
  })

type Draft = {
  /** The reviewer. */
  name: string
  writer: string
  title: string
  link: string
  kind?: 'article' | 'guide'
  /** Like "Community writer". */
  role?: string
}
export const draftToReview = ({ name, writer, title, link, kind = 'article', role }: Draft) =>
  compose({
    look: 'dashboard',
    subject: about('To review: ', title),
    preview: `${firstName(writer)} sent a draft. It is ready for your eyes.`,
    title: 'A draft is waiting for you.',
    icon: 'rate-review',
    parts: [
      hello(
        name,
        `${firstName(writer)} sent ${kind === 'article' ? 'an article' : 'a guide'} for review. Read it as visitors will see it. Then publish it, or leave a note.`,
      ),
      {
        facts: [
          ['Title', title],
          ['Writer', role ? `${writer}, ${role}` : writer],
        ],
      },
      button('Read the draft', link, 'rate-review'),
    ],
    why: 'You get this email because you can publish articles on the club website.',
  })

const mostNotes = 5
export const draftNotes = ({
  name,
  title,
  link,
  notes,
  from,
  message = '',
}: Text & { notes: Note[]; from: string; message?: string }) => {
  const reader = firstName(from)
  const amount = notes.length === 1 ? '1 note' : `${notes.length} notes`
  const did = notes.length > 0 ? `left ${amount}` : 'wrote to you'
  const more = notes.length - mostNotes
  return compose({
    look: 'dashboard',
    subject: about('Notes on: ', title),
    preview: `${reader} read it and ${did}.`,
    title: notes.length > 0 ? 'Your draft has notes.' : 'Your draft needs a change.',
    icon: 'edit',
    parts: [
      hello(
        name,
        `${reader} read “${oneLine(title)}” and ${did}. Change what you like, then send it again.`,
      ),
      ...(message.trim() ? [{ quote: message, label: `${reader} wrote` }] : []),
      ...(notes.length > 0 ? [{ notes: notes.slice(0, mostNotes) }] : []),
      ...(more > 0 ? [{ quiet: `You find ${more} more in your draft.` }] : []),
      button('Open my draft', link, 'edit'),
    ],
    why: 'You get this email because you wrote this draft.',
  })
}

const oneUse = 'The link works once and ends after 30 minutes.'

export const confirmAddress = ({ link }: { link: string }) =>
  compose({
    look: 'dashboard',
    subject: 'Confirm your email',
    preview: 'One step, and your request goes to an admin.',
    title: 'Confirm your email.',
    icon: 'mail',
    parts: [
      'You asked for access to the club dashboard. First, show us that this address is yours. Then an admin looks at your request.',
      button('Confirm my email', link, 'check'),
      { quiet: oneUse, icon: 'schedule' },
      { safety: true },
    ],
    why: 'If you did not ask for this, ignore it. Nothing happens without the button.',
  })

export const resetPassword = ({ link }: { link: string }) =>
  compose({
    look: 'dashboard',
    subject: 'Choose a new password',
    preview: 'You asked for this. The link works for 30 minutes.',
    title: 'Choose a new password.',
    icon: 'lock',
    parts: [
      'You asked for a new password for the club dashboard.',
      button('Choose a new password', link, 'lock'),
      { quiet: oneUse, icon: 'schedule' },
      { safety: true },
    ],
    why: 'If you did not ask for this, ignore it. Your old password still works.',
  })

type Invite = { link: string; from?: string; role?: string; email?: string }
export const invite = ({ link, from, role, email }: Invite) =>
  compose({
    look: 'dashboard',
    subject: 'Your invitation to the club dashboard',
    preview: 'Choose a password to start. The link ends after 30 minutes.',
    title: 'Help us run the website.',
    icon: 'handshake',
    parts: [
      `${from ? firstName(from) : 'An admin'} invited you to the dashboard of KEC IT Club. Choose a password, and you are ready to start.`,
      ...(role || email
        ? [
            {
              facts: [
                ['Your role', role],
                ['Your login', email],
              ].filter((fact): fact is [string, string] => Boolean(fact[1])),
            },
          ]
        : []),
      button('Accept the invitation', link, 'check'),
      { quiet: oneUse, icon: 'schedule' },
      { safety: true },
    ],
    why: 'If you do not know the club, ignore this email. No account opens without the button.',
  })

type Access = {
  name: string
  role: string
  loginLink: string
  /** What the role can do, in one line. */
  can?: string
}
export const accessGiven = ({ name, role, loginLink, can }: Access) =>
  compose({
    look: 'dashboard',
    subject: 'You have access to the dashboard',
    preview: 'Log in with this email address and start.',
    title: 'You have access.',
    icon: 'check-circle',
    parts: [
      hello(name, 'An admin said yes. Log in with this email address and the password you chose.'),
      { facts: [['Your role', role], ...(can ? [['You can', can] as [string, string]] : [])] },
      button('Log in', loginLink, 'login'),
      { safety: true },
    ],
    why: 'You get this email because this address asked for access to the club dashboard.',
  })

export const accessDeclined = ({ name, contactLink }: { name: string; contactLink: string }) =>
  compose({
    look: 'dashboard',
    subject: 'About your request for access',
    preview: 'An admin looked at it. This is the answer.',
    title: 'No access this time.',
    icon: 'info',
    parts: [
      hello(
        name,
        'Thank you for asking. An admin looked at your request for the club dashboard and did not accept it.',
      ),
      'Think this is a mistake? Tell us, and we look at it again.',
      button('Write to us', contactLink, 'mail'),
    ],
    why: 'You get this email because this address asked for access to the club dashboard.',
  })

export const confirmItsYou = ({ code }: { code: string }) =>
  compose({
    look: 'dashboard',
    subject: 'Your code for the club dashboard',
    preview: 'It works once and ends after 30 minutes.',
    title: 'Is it you?',
    icon: 'lock',
    parts: [
      'Type this code on the page where you asked for it.',
      { code },
      {
        quiet: 'It works once and ends after 30 minutes. Never give it to anyone, also not to us.',
        icon: 'security',
      },
    ],
    why: 'If you did not ask for this, someone may know your password. Choose a new one and tell an admin.',
  })

export const securityNotice = ({ what, contactLink }: { what: string; contactLink: string }) =>
  compose({
    look: 'dashboard',
    subject: 'Your dashboard account changed',
    preview: `${what} Was this you?`,
    title: 'Your account changed.',
    icon: 'warning',
    parts: [
      { facts: [['What', what]] },
      'If this was you, there is nothing to do.',
      'If it was not you, tell us now. We switch the account off until it is safe again.',
      button('Write to us', contactLink, 'mail'),
    ],
    why: 'You get this email because this address belongs, or belonged, to an account of the club dashboard.',
  })

type ChangeAddress = { link: string; isNew: boolean; needsBoth: boolean }

export const changeAddress = ({ link, isNew, needsBoth }: ChangeAddress) =>
  compose({
    look: 'dashboard',
    subject: isNew ? 'Confirm your new email' : 'Your login email is about to change',
    preview: isNew
      ? 'After that, you log in to the dashboard with this address.'
      : 'Is this change from you? Please confirm it here.',
    title: isNew ? 'Confirm your new email.' : 'Is this change from you?',
    icon: 'mail',
    parts: [
      isNew
        ? 'You want to use this address to log in to the club dashboard.'
        : 'Someone who is logged in with this address wants to log in with a different one from now on.',
      button(isNew ? 'Confirm my new email' : 'Yes, change my email', link, 'check'),
      {
        quiet: needsBoth
          ? `${oneUse} The address changes after both addresses confirm it.`
          : oneUse,
        icon: 'schedule',
      },
      { safety: true },
    ],
    why: isNew
      ? 'If you did not ask for this, ignore it.'
      : 'If this was not you, do not press the button. Choose a new password and tell an admin.',
  })
