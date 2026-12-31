import { describe, expect, test } from 'vitest'
import { drawnCover } from '@/lib/picture'
import { findList, listAddress, listParams, postLists, readNext, topicsOf } from './lists'
import type { PostSummary } from './post'

const post = (slug: string, theme: string, level = 'all'): PostSummary => ({
  slug,
  theme,
  level,
  title: slug,
  summary: '',
  id: 1,
  readingMinutes: 1,
  author: 'Asha Example',
  isByCommunity: false,
  publishedAt: '2026-01-01T00:00:00Z',
  changedAt: '2026-01-01T00:00:00Z',
  cover: drawnCover(null),
})
const posts = [
  post('a', 'story'),
  post('b', 'code', 'intermediate'),
  post('c', 'story', 'beginner'),
  post('d', 'code', 'beginner'),
  post('e', 'story'),
]
const slugs = (list: PostSummary[] | undefined) => list?.map(({ slug }) => slug).join('')

test('topics are the themes in use, then the levels from easy to hard', () => {
  expect(topicsOf(posts)).toEqual(['all', 'code', 'story', 'beginner', 'intermediate'])
  expect(topicsOf([])).toEqual(['all'])
})

describe('a list has its own address', () => {
  const lists = postLists(posts, { size: 2 })
  const at = (...path: string[]) => slugs(findList(lists, 'blog', path)?.posts)

  test('only the first page of everything has none below the section', () => {
    expect(listAddress('blog', 'all', 1)).toBe('/blog')
    expect(listAddress('blog', 'all', 2)).toBe('/blog/topic/all/2')
    expect(listAddress('blog', 'story', 1)).toBe('/blog/topic/story')
  })

  test('each finds its own posts', () => {
    expect(slugs(lists[0]?.posts)).toBe('ab')
    expect(at('all', '3')).toBe('e')
    expect(at('story')).toBe('ac')
    expect(at('story', '2')).toBe('e')
    expect(at('beginner')).toBe('cd')
  })

  test.each([
    ['all'],
    ['story', '1'],
    ['story', '3'],
    ['story', '02'],
    ['story', '2', 'x'],
    ['nothing'],
    ['constructor'],
  ])('/%s/%s finds nothing', (...path) => {
    expect(findList(lists, 'blog', path.filter(Boolean))).toBeUndefined()
  })

  test('every address that is built is found again, and there is always one', () => {
    const params = listParams(lists, 'blog')
    expect(params).toHaveLength(lists.length - 1)
    for (const { list } of params) expect(findList(lists, 'blog', list)).toBeDefined()
    expect(listParams(postLists([], { size: 2 }), 'blog')).toHaveLength(1)
  })
})

test('the large article on top is not in the list below it, but in its topic', () => {
  const lists = postLists(posts, { size: 6, onTop: 1 })
  expect(slugs(lists[0]?.posts)).toBe('bcde')
  expect(slugs(findList(lists, 'blog', ['story'])?.posts)).toBe('ace')
})

test('read next starts with the same theme and never shows the post itself', () => {
  expect(slugs(readNext(posts, posts[2]!))).toBe('aeb')
})
