import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, test } from 'vitest'
import { drawnCover } from '@/lib/picture'
import { clubData, eventData, JsonLd, postData, trailData } from './json-ld'

const event = {
  slug: 'first-website',
  title: 'Build your first website',
  summary: 'Make one page.',
  place: 'Computer lab',
  startsAt: '2027-02-14T04:15:00Z',
  endsAt: '2027-02-14T20:00:00Z',
  cover: drawnCover('javascript-color'),
  registration: {
    way: 'form' as const,
    googleFormUrl: null,
    opensAt: null,
    closesAt: null,
    closedByHand: false,
    seatLimit: 40,
    seatsTaken: 12,
    waitingList: false,
  },
}
const before = Date.parse('2027-02-01T06:00:00Z')
const post = {
  id: 12,
  slug: 'your-first-ctf',
  title: 'Your first CTF',
  summary: 'Find a flag.',
  theme: 'ctf',
  level: 'beginner',
  readingMinutes: 4,
  author: 'Made-up Writer',
  isByCommunity: false,
  publishedAt: '2027-01-01T20:00:00Z',
  changedAt: '2027-01-03T06:00:00Z',
  cover: { src: 'https://files.test/a.webp', width: 1600, height: 900, alt: '' },
}
const draw = (data: Parameters<typeof JsonLd>[0]['data']) =>
  renderToStaticMarkup(createElement(JsonLd, { data }))
/** What a search engine reads: everything up to the first end of a script. */
const read = (html: string) =>
  JSON.parse(/^<script type="application\/ld\+json">(.*?)<\/script/s.exec(html)![1]!)

test('no words of a person can end the script, and they arrive unchanged', () => {
  const attack = '</script><script>alert(1)</script><!-- <script> "\\ \u2028 & नेपाल'
  const html = draw([
    eventData({ ...event, title: attack, summary: attack, place: attack }, before, true),
    postData('article', { ...post, title: attack, author: attack }),
    trailData('blog', { slug: 'x', title: attack }),
    ...clubData({ place: attack, links: [] }),
  ])
  expect(html.match(/</g)).toHaveLength(2)
  const [first, second] = read(html)['@graph']
  expect([first.name, first.location.name, second.headline]).toEqual([attack, attack, attack])
})

test('empty settings leave nothing behind, not even an empty field', () => {
  const [, club] = read(draw(clubData({ place: '', links: [] })))['@graph']
  expect(Object.keys(club)).toEqual([
    '@type',
    '@id',
    'name',
    'url',
    'logo',
    'alternateName',
    'description',
    'parentOrganization',
  ])
  const full = clubData({ place: 'Made-up Street', links: ['https://example.com/club'] })[1]
  expect(full).toMatchObject({
    address: { streetAddress: 'Made-up Street' },
    sameAs: ['https://example.com/club'],
  })
})

test('an event has the hours of Nepal, also when it ends after midnight there', () => {
  expect(eventData(event, before, true)).toMatchObject({
    startDate: '2027-02-14T10:00:00+05:45',
    endDate: '2027-02-15T01:45:00+05:45',
    eventStatus: 'https://schema.org/EventScheduled',
    maximumAttendeeCapacity: 40,
    remainingAttendeeCapacity: 28,
  })
})

test('a cancelled event keeps its day and promises no seats', () => {
  const data = eventData({ ...event, cancelled: { reason: 'Rain' } }, before, true)
  expect(data).toMatchObject({
    startDate: '2027-02-14T10:00:00+05:45',
    eventStatus: 'https://schema.org/EventCancelled',
  })
  expect(data.maximumAttendeeCapacity ?? data.remainingAttendeeCapacity).toBeUndefined()
})

test('an event that is over has no seats left to offer', () => {
  const text = JSON.stringify(eventData(event, Date.parse('2027-02-20T06:00:00Z'), true))
  expect(text).not.toContain('Capacity')
})

test('what the page does not say is not in the facts of an event', () => {
  const { registration } = event
  const data = eventData(
    {
      ...event,
      place: '',
      summary: '',
      registration: { ...registration, seatLimit: null },
    },
    before,
    true,
  )
  const text = JSON.stringify(data)
  for (const word of ['location', 'description', 'Capacity', 'offers', 'price', 'Free'])
    expect(text).not.toContain(word)
  const overfull = { ...registration, seatsTaken: 41 }
  expect(
    eventData({ ...event, registration: overfull }, before, true).remainingAttendeeCapacity,
  ).toBe(0)
})

test('a guide and an article say who wrote them and when', () => {
  expect(postData('article', post)).toMatchObject({
    '@type': 'BlogPosting',
    url: expect.stringMatching(/\/blog\/your-first-ctf$/),
    datePublished: '2027-01-02T01:45:00+05:45',
    dateModified: '2027-01-03T11:45:00+05:45',
    author: { '@type': 'Person', name: 'Made-up Writer' },
    image: 'https://files.test/a.webp',
  })
  expect(postData('guide', { ...post, author: '' })).toMatchObject({
    '@type': 'Article',
    url: expect.stringMatching(/\/guides\/your-first-ctf$/),
    author: undefined,
  })
  expect(postData('guide', { ...post, author: 'KEC IT Club' }).author).toMatchObject({
    '@type': 'Organization',
  })
})

test('a drawn cover is a full address of a PNG', () => {
  expect(eventData(event, before, true).image).toMatch(
    /^http.*\/art\/share\/javascript-color\.png$/,
  )
})

test('seats are there only when the page shows them', () => {
  const seats = (data: object) => JSON.stringify(data).includes('Capacity')
  const later = { ...event.registration, opensAt: '2027-02-10T06:00:00Z' }
  const full = { ...event.registration, seatsTaken: 40 }
  expect(seats(eventData(event, before, true))).toBe(true)
  expect(seats(eventData({ ...event, registration: full }, before, true))).toBe(true)
  expect(seats(eventData(event, before, false))).toBe(false)
  expect(seats(eventData({ ...event, registration: later }, before, true))).toBe(false)
})

test.each([
  [
    'Online',
    { '@type': 'VirtualLocation', url: expect.stringMatching(/\/events\/first-website$/) },
  ],
  ['online.', { '@type': 'VirtualLocation' }],
  ['Computer lab and online', 'Computer lab and online'],
  ['Computer lab', { '@type': 'Place', address: 'Computer lab' }],
])('the place "%s" gets an address only when it is one', (place, location) => {
  const data = eventData({ ...event, place }, before, true).location
  if (typeof location === 'string') expect(data).toBe(location)
  else expect(data).toMatchObject(location)
})
