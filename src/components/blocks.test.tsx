import { render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import type { ShownBlock } from '@/lib/blocks-shown'
import { Blocks, headingsOf } from './blocks'

const attack = '<script>alert(1)</script><img src=x onerror=alert(1)>'
const span = { text: attack, bold: true, italic: true, code: true } as const
const picture = {
  src: '/lab.webp',
  small: '/lab-small.webp',
  width: 1200,
  height: 675,
  alt: attack,
}

const everyKind: ShownBlock[] = [
  { type: 'text', text: [span, { ...span, link: '/events' }] },
  { type: 'heading', text: attack },
  { type: 'list', ordered: true, items: [[span]] },
  { type: 'list', ordered: false, items: [[span]] },
  { type: 'quote', text: attack, name: attack, about: attack },
  { type: 'code', title: attack, code: attack },
  { type: 'image', mediaId: 1, caption: attack, picture },
  { type: 'note', tone: 'danger', title: attack, text: attack },
  { type: 'question', question: attack, answer: attack },
]

test('HTML in any field of any block shows as plain words', () => {
  const { container } = render(<Blocks blocks={everyKind} />)
  expect(container.querySelector('script, [onerror], img[src=x]')).toBeNull()
  expect(container.textContent?.split('<script>alert(1)</script>')).toHaveLength(16)
})

test('a photo keeps its place and loads the small file on a phone', () => {
  const photo: ShownBlock = { type: 'image', mediaId: 1, caption: '', picture }
  const tall = { ...photo, picture: { ...picture, small: undefined, width: 900, height: 1600 } }
  const { container } = render(<Blocks blocks={[photo, tall]} />)
  const [wide, high] = container.querySelectorAll('img')
  expect(wide!.outerHTML).toContain('srcset="/lab-small.webp 640w, /lab.webp 1200w"')
  expect(wide!.outerHTML).toContain('sizes="(min-width: 75rem) 57.5rem, 100vw"')
  expect(wide!.outerHTML).toMatch(/width="1200" height="675".*loading="lazy"/)
  expect(high!.getAttribute('srcset')).toBeNull()
  // At most 720 px high, so it fits on one screen.
  expect(high!.style.maxWidth).toBe('405px')
})

test('a quote without a name keeps the rest', () => {
  render(<Blocks blocks={[{ type: 'quote', text: 'Hi', name: '', about: 'A visitor' }]} />)
  expect(screen.getByText('A visitor')).toBeTruthy()
})

describe('links', () => {
  const linkTo = (link: string) =>
    render(<Blocks blocks={[{ type: 'text', text: [{ text: 'here', link }] }]} />)

  test('our own address stays in this tab, another website opens a new one', () => {
    linkTo('/events/made-up')
    expect(screen.getByRole('link', { name: 'here' }).getAttribute('target')).toBeNull()
    linkTo('https://example.com')
    const outside = screen.getByRole('link', { name: /^here.*new tab/ })
    expect(outside.getAttribute('rel')).toBe('noopener noreferrer')
  })

  test.each(['javascript:alert(1)', '//example.com', '/\\example.com', 'data:text/html,x', ''])(
    '%j is no link, and its words stay',
    (link) => {
      linkTo(link)
      expect(screen.queryByRole('link')).toBeNull()
      expect(screen.getByText('here')).toBeTruthy()
    },
  )
})

describe('headings', () => {
  const heading = (text: string): ShownBlock => ({ type: 'heading', text })

  test('each has its own address, also in Nepali or with the same words', () => {
    const blocks = ['Decode it!', 'Decode it', 'Decode it 2', 'झण्डा खोज्नुहोस्', '?'].map(heading)
    const ids = headingsOf(blocks).map(({ id }) => id)
    expect(ids).toEqual([
      'section-decode-it',
      'section-decode-it-2',
      'section-decode-it-2-2',
      'section-झण्डा-खोज्नुहोस्',
      'section-',
    ])
    render(<Blocks blocks={blocks} />)
    expect(screen.getAllByRole('heading', { level: 2 }).map(({ id }) => id)).toEqual(ids)
  })

  test('a guide counts its steps', () => {
    render(<Blocks blocks={[heading('Look'), heading('Send')]} steps />)
    expect(screen.getByRole('heading', { name: '1. Look' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: '2. Send' })).toBeTruthy()
  })
})
