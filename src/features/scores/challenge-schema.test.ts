import { expect, test } from 'vitest'
import { saveChallengeSchema, setFlagSchema } from './challenge-schema'
import { inputMoment } from './moment'

const typed = {
  event: 1,
  title: '  Look   behind the page ',
  slug: '/dristi/ctf/Look-behind/',
  category: 'Reverse Engineering',
  points: '100',
  opens: '2030-01-12T10:00',
  closes: '2030-01-12T14:00',
  blocks: '[]',
}
const problems = (more: object) =>
  saveChallengeSchema
    .safeParse({ ...typed, ...more })
    .error?.issues.map(({ path }) => path.join('.')) ?? []

test('turns what people type into the columns of the database', () => {
  expect(saveChallengeSchema.parse(typed)).toEqual({
    event: 1,
    id: undefined,
    version: undefined,
    challenge: {
      title: 'Look behind the page',
      slug: 'look-behind',
      category: 'reverse-engineering',
      points: 100,
      blocks: [],
      opens_at: '2030-01-12T04:15:00.000Z',
      closes_at: '2030-01-12T08:15:00.000Z',
    },
  })
  expect(inputMoment('2030-01-12T04:15:00.000Z')).toBe(typed.opens)
  expect(saveChallengeSchema.parse({ ...typed, publish: true }).challenge).toMatchObject({
    state: 'published',
  })
})

test('marks the field that is wrong', () => {
  expect(problems({ closes: typed.opens })).toEqual(['closes'])
  expect(problems({ points: '0' })).toEqual(['points'])
  expect(problems({ points: '1.5' })).toEqual(['points'])
  expect(problems({ points: '10001' })).toEqual(['points'])
  expect(problems({ slug: 'two words' })).toEqual(['slug'])
  expect(problems({ category: '???' })).toEqual(['category'])
  expect(problems({ opens: undefined })).toEqual(['opens'])
  expect(problems({ opens: '2030-13-45T10:00' })).toEqual(['opens'])
  expect(problems({ title: ' ' })).toEqual(['title'])
})

test('spaces around a flag do not count', () => {
  expect(setFlagSchema.parse({ challenge: 1, flag: ' made{up} ' }).flag).toBe('made{up}')
  expect(setFlagSchema.safeParse({ challenge: 1, flag: '  ' }).success).toBe(false)
})
