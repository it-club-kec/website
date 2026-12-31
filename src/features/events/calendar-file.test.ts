import { expect, test } from 'vitest'
import {
  calendarFeed,
  calendarFile,
  googleCalendarLink,
  outlookCalendarLink,
} from './calendar-file'

const event = {
  id: 17,
  version: 3,
  updatedAt: '2027-01-20T10:11:12.345678+00:00',
  title: 'Made-up workshop',
  summary: 'Write a small program.',
  place: 'Computer lab',
  startsAt: '2027-02-14T04:15:00+00:00',
  endsAt: '2027-02-14T07:15:00+00:00',
}
const address = 'https://club.example/events/made-up-workshop'
const bytes = (line: string) => new TextEncoder().encode(line).length
const unfold = (file: string) => file.replaceAll('\r\n ', '').split('\r\n')

test('writes one event with times in UTC and Windows line ends', () => {
  const file = calendarFile(event, address)
  expect(unfold(file)).toEqual([
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KEC IT Club//Events//EN',
    'BEGIN:VEVENT',
    'UID:event-17@kec-it-club',
    'DTSTAMP:20270120T101112Z',
    'LAST-MODIFIED:20270120T101112Z',
    'SEQUENCE:3',
    'STATUS:CONFIRMED',
    'DTSTART:20270214T041500Z',
    'DTEND:20270214T071500Z',
    'SUMMARY:Made-up workshop',
    'LOCATION:Computer lab',
    `DESCRIPTION:Write a small program.\\n${address}`,
    `URL:${address}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:In 3 days: Made-up workshop',
    'TRIGGER:-P3D',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:In 1 day: Made-up workshop',
    'TRIGGER:-P1D',
    'END:VALARM',
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:In 3 hours: Made-up workshop',
    'TRIGGER:-PT3H',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ])
  expect(file.replaceAll('\r\n', '')).not.toMatch(/[\r\n]/)
})

test('keeps its identity when the event is renamed or moved, and says that it changed', () => {
  const lines = unfold(
    calendarFile({ ...event, title: 'New name', version: 4 }, `${address}-again`),
  )
  expect(lines).toContain('UID:event-17@kec-it-club')
  expect(lines).toContain('SEQUENCE:4')
})

test('nothing in a title can start a new line or a new value', () => {
  for (const lineEnd of ['\r\n', '\n', '\r', '\u2028', '\u0085', '\v']) {
    const title = `Talk${lineEnd}ATTENDEE:mailto:someone@example.test${lineEnd} BEGIN:VALARM`
    const lines = unfold(calendarFile({ ...event, title, place: title, summary: title }, address))
    expect(lines).toHaveLength(33)
    expect(lines.filter((line) => /^ATTENDEE/.test(line))).toEqual([])
    expect(lines.filter((line) => line === 'BEGIN:VALARM')).toHaveLength(3)
  }
  const lines = unfold(calendarFile({ ...event, title: 'Bread, butter; and \\n' }, address))
  expect(lines).toContain('SUMMARY:Bread\\, butter\\; and \\\\n')
})

test('folds at 75 bytes and never inside a letter', () => {
  const title = 'काठमाडौंमा कार्यशाला 🎉 '.repeat(12).trim()
  const file = calendarFile({ ...event, title }, address)
  for (const line of file.split('\r\n')) expect(bytes(line)).toBeLessThanOrEqual(75)
  expect(file).not.toContain('\ufffd')
  expect(unfold(file)).toContain(`SUMMARY:${title}`)
})

test('leaves out a place that is not known', () => {
  expect(calendarFile({ ...event, place: '' }, address)).not.toContain('LOCATION')
})

test('the Google link carries the same times and cannot be broken by a title', () => {
  const link = new URL(googleCalendarLink({ ...event, title: 'A&dates=1#b' }, address))
  expect(link.origin).toBe('https://calendar.google.com')
  expect(Object.fromEntries(link.searchParams)).toEqual({
    action: 'TEMPLATE',
    text: 'A&dates=1#b',
    dates: '20270214T041500Z/20270214T071500Z',
    details: `Write a small program.\n${address}`,
    location: 'Computer lab',
  })
})

test('a cancelled event keeps its identity, says so, and rings no more', () => {
  const lines = unfold(calendarFile({ ...event, version: 5, cancelled: { reason: '' } }, address))
  expect(lines).toContain('UID:event-17@kec-it-club')
  expect(lines).toContain('SEQUENCE:5')
  expect(lines).toContain('STATUS:CANCELLED')
  expect(lines).toContain('SUMMARY:Cancelled: Made-up workshop')
  expect(lines).not.toContain('BEGIN:VALARM')
})

test('the calendar to follow holds every event, without alarms', () => {
  const lines = unfold(
    calendarFeed([
      { ...event, address },
      { ...event, id: 18, cancelled: { reason: '' }, address },
    ]),
  )
  expect(lines.filter((line) => line.startsWith('UID:'))).toEqual([
    'UID:event-17@kec-it-club',
    'UID:event-18@kec-it-club',
  ])
  expect(lines.filter((line) => line === 'BEGIN:VCALENDAR')).toHaveLength(1)
  expect(lines).toContain('STATUS:CANCELLED')
  expect(lines).toContain('X-WR-CALNAME:KEC IT Club')
  expect(lines).not.toContain('BEGIN:VALARM')
  expect(unfold(calendarFeed([]))).toContain('END:VCALENDAR')
})

test('the Outlook link carries the same times and cannot be broken by a title', () => {
  const link = new URL(outlookCalendarLink({ ...event, title: 'A&startdt=1 + b#c' }, address))
  expect(link.origin).toBe('https://outlook.office.com')
  expect(link.search).not.toContain('+')
  expect(Object.fromEntries(link.searchParams)).toMatchObject({
    subject: 'A&startdt=1 + b#c',
    startdt: '2027-02-14T04:15:00.000Z',
    enddt: '2027-02-14T07:15:00.000Z',
    location: 'Computer lab',
  })
})
