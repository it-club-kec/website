import { expect, test } from 'vitest'
import { fromMarkdown } from '@/lib/markdown'
import { drawnCover } from '@/lib/picture'
import { siteUrl } from '@/lib/public-env'
import { asMarkdown } from './as-markdown'
import type { Post } from './post'

const post: Post = {
  id: 12,
  slug: 'your-first-ctf',
  title: 'Your first CTF',
  summary: 'Find a flag.',
  theme: 'ctf',
  level: 'beginner',
  readingMinutes: 1,
  author: 'Made-up [Writer](https://example.com)',
  isByCommunity: false,
  publishedAt: '2027-01-01T06:00:00Z',
  changedAt: '2027-01-03T06:00:00Z',
  cover: drawnCover(null),
  blocks: [
    { id: 1, type: 'heading', text: 'Start' },
    { id: 2, type: 'text', text: [{ text: 'Read ' }, { text: 'the rules', link: '/house-rules' }] },
    {
      ...{ id: 3, type: 'image', mediaId: 5, caption: 'A room' },
      picture: { src: 'https://files.test/a.webp', width: 16, height: 9, alt: 'Desks' },
    },
    { id: 4, type: 'code', title: 'sh', code: 'echo "media:5 </script>"' },
  ],
}

test('the file holds the whole article, and every address in it is a full one', () => {
  const text = asMarkdown('guide', post)
  expect(text).toContain('title: Your first CTF')
  expect(text).toContain('## Start')
  expect(text).toContain(`[the rules](${siteUrl}/house-rules)`)
  expect(text).toContain('Picture: [A room](https://files.test/a.webp)')
  expect(text).toContain('echo "media:5 </script>"')
  expect(fromMarkdown(text)).toMatchObject({ summary: 'Find a flag.' })
})

test('the last line says who, when and where, and a name cannot make a link', () => {
  const last = asMarkdown('guide', post).trimEnd().split('\n').at(-1)
  expect(last).toContain('1 January 2027, changed 3 January 2027')
  expect(last).toContain(`${siteUrl}/guides/your-first-ctf`)
  expect(last).not.toContain('[Writer](https://example.com)')
})
