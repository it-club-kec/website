import { expect, test } from 'vitest'
import { detailsSchema, registrationSchema, type Details } from './schema'

const details: Details = {
  title: 'Build your first website',
  slug: '/events/first-website',
  date: '2027-02-14',
  starts: '10:00',
  ends: '13:00',
  place: 'Computer lab',
  kind: 'workshop',
  summary: '',
  coverKey: 'website-color',
  coverId: '',
  blocks: '[]',
  schedule: [],
}
const step = { day: '0', time: '10:30', title: 'HTML', details: '', isBreak: false }

const wrong = (more: Partial<Details>) => {
  const { error } = detailsSchema.safeParse({ ...details, ...more })
  return Object.fromEntries(
    (error?.issues ?? []).map(({ path, message }) => [path.join('.'), message]),
  )
}

test('times are times in Nepal', () => {
  const { event, steps } = detailsSchema.parse({ ...details, schedule: [step] })
  expect(event.starts_at).toBe('2027-02-14T04:15:00.000Z')
  expect(event.ends_at).toBe('2027-02-14T07:15:00.000Z')
  expect(steps).toEqual([
    { starts_at: '2027-02-14T04:45:00.000Z', title: 'HTML', details: '', is_break: false },
  ])
})

test('a night event ends on the next day, and its schedule goes on after midnight', () => {
  const night = { lastDay: '2027-02-15', starts: '18:00', ends: '08:00' }
  const { event, steps } = detailsSchema.parse({
    ...details,
    ...night,
    schedule: [{ ...step, day: '1', time: '00:30' }],
  })
  expect(event.ends_at).toBe('2027-02-15T02:15:00.000Z')
  expect(steps[0]?.starts_at).toBe('2027-02-14T18:45:00.000Z')
})

test.each<[string, Partial<Details>, string]>([
  ['an end before the start', { ends: '09:00' }, 'ends'],
  ['an end at the start', { ends: '10:00' }, 'ends'],
  ['a last day before the first', { lastDay: '2027-02-13' }, 'lastDay'],
  ['a wrong year at the end', { lastDay: '2028-02-14' }, 'lastDay'],
  ['a wrong year at the start', { date: '0227-02-14' }, 'date'],
  ['a line before the start', { schedule: [{ ...step, time: '09:59' }] }, 'schedule.0.time'],
  ['a line after the end', { schedule: [step, { ...step, time: '13:00' }] }, 'schedule.1.time'],
  ['a line without words', { schedule: [{ ...step, title: ' ' }] }, 'schedule.0.title'],
  ['a link with spaces', { slug: 'first website' }, 'slug'],
  ['no link', { slug: '/events/' }, 'slug'],
  ['a link that is only a number', { slug: '2027' }, 'slug'],
  ['a cover that does not exist', { coverKey: 'cats-color' as never }, 'coverKey'],
])('%s is a mistake on its own field', (_, more, field) => {
  expect(Object.keys(wrong(more))).toEqual([field])
})

test.each([
  'first-website',
  '/events/first-website',
  'https://kecitclub.example/events/First-Website/',
])('%s is a link', (slug) =>
  expect(detailsSchema.parse({ ...details, slug }).event.slug).toBe('first-website'),
)

test('publishing is the only thing that changes the state', () => {
  expect(detailsSchema.parse(details).event).not.toHaveProperty('state')
  expect(detailsSchema.parse({ ...details, publish: true }).event).toHaveProperty(
    'state',
    'published',
  )
})

const event = { id: 1, version: 1 }

test('an empty limit means no limit, and an empty time means none', () => {
  expect(registrationSchema.parse({ ...event, way: 'form', waitingList: false }).event).toEqual({
    registration: 'form',
    opens_at: null,
    closes_at: null,
    seat_limit: null,
    waiting_list: false,
  })
})

test('a choice leaves alone what it does not use', () => {
  expect(registrationSchema.parse({ ...event, way: 'none' }).event).toEqual({
    registration: 'none',
  })
  const googleForm = 'https://forms.gle/made-up'
  const google = registrationSchema.parse({ ...event, way: 'google', googleForm }).event
  expect(google).not.toHaveProperty('seat_limit')
})

test.each([
  ['closes before it opens', { opens: '2027-02-10T10:00', closes: '2027-02-09T10:00' }, 'closes'],
  ['no seats', { seats: '0' }, 'seats'],
  ['half a seat', { seats: '2.5' }, 'seats'],
  ['too many seats', { seats: '5001' }, 'seats'],
])('registration with a mistake: %s', (_, more, field) => {
  const { error } = registrationSchema.safeParse({
    ...event,
    way: 'form',
    waitingList: true,
    ...more,
  })
  expect(error?.issues.map(({ path }) => path.join('.'))).toEqual([field])
})

test.each(['https://example.com/forms', 'http://forms.gle/x', 'javascript:alert(1)', ''])(
  '%s is not a Google Form',
  (googleForm) =>
    expect(registrationSchema.safeParse({ ...event, way: 'google', googleForm }).success).toBe(
      false,
    ),
)
