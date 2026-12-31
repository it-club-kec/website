import { manyLines, oneLine } from '@/lib/plain-text'
import type { EventSummary } from './event'

type Entry = Pick<EventSummary, 'title' | 'summary' | 'place' | 'startsAt' | 'endsAt'>

/** 20270214T041500Z. With the Z it is UTC, so every calendar shows it at the right moment. */
const utc = (at: string) => `${new Date(at).toISOString().replace(/[-:]|\.\d+Z/g, '')}Z`
const details = ({ summary }: Entry, address: string) => manyLines(`${summary}\n${address}`)

/** RFC 5545, 3.3.11. Every control character is gone before, so text can never start a line of its own. */
const text = (words: string) => words.replace(/[\\;,]/g, '\\$&').replaceAll('\n', '\\n')

/** RFC 5545, 3.1: at most 75 bytes on a line, and the next one starts with a space. */
function fold(line: string) {
  const lines = ['']
  let bytes = 0
  for (const letter of line) {
    const size = new TextEncoder().encode(letter).length
    if (bytes + size > 75) {
      lines.push(' ')
      bytes = 1
    }
    lines[lines.length - 1] += letter
    bytes += size
  }
  return lines.join('\r\n')
}

type Dated = Entry & { id: number; version: number; updatedAt: string; cancelled?: object }

const alarms = [
  ['3 days', '-P3D'],
  ['1 day', '-P1D'],
  ['3 hours', '-PT3H'],
]

function entry(event: Dated, address: string, hasAlarms: boolean) {
  const changed = utc(event.updatedAt)
  const place = text(oneLine(event.place))
  const title = text(oneLine(event.title))
  return [
    'BEGIN:VEVENT',
    `UID:event-${event.id}@kec-it-club`,
    `DTSTAMP:${changed}`,
    `LAST-MODIFIED:${changed}`,
    `SEQUENCE:${event.version}`,
    `STATUS:${event.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
    `DTSTART:${utc(event.startsAt)}`,
    `DTEND:${utc(event.endsAt)}`,
    `SUMMARY:${event.cancelled ? 'Cancelled: ' : ''}${title}`,
    ...(place ? [`LOCATION:${place}`] : []),
    `DESCRIPTION:${text(details(event, address))}`,
    `URL:${address}`,
    ...(hasAlarms && !event.cancelled
      ? alarms.flatMap(([words, before]) => [
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          `DESCRIPTION:In ${words}: ${title}`,
          `TRIGGER:${before}`,
          'END:VALARM',
        ])
      : []),
    'END:VEVENT',
  ]
}

const calendar = (lines: string[]) =>
  [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KEC IT Club//Events//EN',
    ...lines,
    'END:VCALENDAR',
    '',
  ]
    .map(fold)
    .join('\r\n')

/**
 * A file for Apple and every other calendar. The ID never changes and the version grows with every edit,
 * so adding the file again changes the old entry instead of making a second one, also when it is cancelled.
 */
export const calendarFile = (event: Dated, address: string) => calendar(entry(event, address, true))

/** Everything we do, for people who follow it. Without alarms: nobody asked to be woken for every event. */
export const calendarFeed = (events: (Dated & { address: string })[]) =>
  calendar([
    'METHOD:PUBLISH',
    'NAME:KEC IT Club',
    'X-WR-CALNAME:KEC IT Club',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
    ...events.flatMap((event) => entry(event, event.address, false)),
  ])

/** Not outlook.live.com: that one is only for private accounts. Here a college account can log in too. */
export const outlookCalendarLink = (event: Entry, address: string) =>
  `https://outlook.office.com/calendar/0/deeplink/compose?${new URLSearchParams({
    path: '/calendar/action/compose',
    rru: 'addevent',
    subject: event.title,
    startdt: new Date(event.startsAt).toISOString(),
    enddt: new Date(event.endsAt).toISOString(),
    location: event.place,
    body: details(event, address),
  })
    .toString()
    .replaceAll('+', '%20')}`

export const googleCalendarLink = (event: Entry, address: string) =>
  `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${utc(event.startsAt)}/${utc(event.endsAt)}`,
    details: details(event, address),
    location: event.place,
  })}`
