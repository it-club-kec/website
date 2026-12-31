import { expect, test } from 'vitest'
import { laterOf, levelName, postDescription, themeName, type PostSummary } from './post'

test('a theme is stored short and shown as words', () => {
  expect(themeName('how-to')).toBe('How to')
  expect(themeName('story')).toBe('Story')
})

test('a level is shown as words', () => {
  expect(levelName('all')).toBe('All levels')
  expect(levelName('beginner')).toBe('Beginner')
})

test('a planned post changed when it came online, not when it was written', () => {
  const [written, online] = ['2027-01-01T06:00:00Z', '2027-01-05T06:00:00+00:00']
  expect(laterOf(written, online)).toBe(online)
  expect(laterOf('2027-01-09T06:00:00Z', online)).toBe('2027-01-09T06:00:00Z')
})

test('a description says what it is, also without a summary', () => {
  const post = (summary: string, level: string) => ({ summary, level }) as PostSummary
  expect(postDescription(post('Find a flag.', 'beginner'), 'guide')).toBe(
    'Find a flag. A beginner guide from KEC IT Club.',
  )
  expect(postDescription(post('Go on.', 'advanced'), 'guide')).toContain('An advanced guide')
  expect(postDescription(post('', 'all'), 'article')).toBe('An article from KEC IT Club.')
})
