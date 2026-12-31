import { plainYak } from '@/components/art/yak-style'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, test } from 'vitest'
import { drawnCover, type Picture } from '@/lib/picture'
import { AnyLink } from './any-link'
import { CardPicture } from './card'
import { MemberCard, TeamCard } from './member-cards'
import type { Member } from '@/features/people/person'

const member: Member = {
  id: 1,
  name: 'Asha Example',
  title: 'President',
  quote: null,
  group: 'Committee',
  yak: plainYak,
  photo: null,
  links: { github: null, linkedin: null, email: null },
}

describe('a link that staff wrote', () => {
  test('stays on our site for our own address', () => {
    render(<AnyLink href="/events/made-up">Open</AnyLink>)
    const link = screen.getByRole('link', { name: 'Open' })
    expect(link.getAttribute('href')).toBe('/events/made-up')
    expect(link.getAttribute('target')).toBeNull()
  })

  test('says that another website opens in a new tab', () => {
    render(<AnyLink href="https://example.com">Open</AnyLink>)
    const link = screen.getByRole('link', { name: /^Open.*opens in a new tab/ })
    expect(link.getAttribute('rel')).toBe('noopener noreferrer')
  })

  test.each([
    'javascript:alert(1)',
    '//example.com',
    '/\\example.com',
    '/\t/example.com',
    'http://example.com',
    '',
  ])('does not show for %j', (href) => {
    render(<AnyLink href={href}>Open</AnyLink>)
    expect(screen.queryByText('Open')).toBeNull()
  })
})

describe('the links of a member', () => {
  test('only the filled ones show, and each says whose it is', () => {
    const links = {
      github: 'https://example.com',
      linkedin: 'javascript:x',
      email: 'a@example.com',
    }
    render(<TeamCard member={{ ...member, links }} />)
    const shown = screen
      .getAllByRole('link')
      .map((link) => [link.textContent, link.getAttribute('target')])
    expect(shown).toEqual([
      ['Asha Example, GitHub (opens in a new tab)', '_blank'],
      ['Asha Example, Email', null],
    ])
  })

  test('no links means no empty list', () => {
    render(<TeamCard member={member} />)
    expect(screen.queryByRole('list')).toBeNull()
  })
})

describe('the picture of a card', () => {
  const photo: Picture = {
    src: '/photo.webp',
    small: '/photo-small.webp',
    width: 1600,
    height: 900,
    alt: 'People at a table',
  }
  const shown = () => screen.getByRole('img', { name: photo.alt })

  test('a photo lets the browser choose between two files', () => {
    render(<CardPicture picture={photo} sizes="142px" />)
    expect(shown().getAttribute('srcset')).toBe('/photo-small.webp 640w, /photo.webp 1600w')
    expect(shown().getAttribute('sizes')).toBe('142px')
    expect(shown().getAttribute('src')).toBe('/photo.webp')
  })

  test('a photo that is already small has one file, so its width is never a lie', () => {
    render(<CardPicture picture={{ ...photo, width: 500 }} />)
    expect(shown().getAttribute('srcset')).toBeNull()
  })

  test('a drawing has one file', () => {
    render(<CardPicture picture={{ ...drawnCover('talk-color'), alt: photo.alt }} />)
    expect(shown().getAttribute('srcset')).toBeNull()
    expect(shown().getAttribute('sizes')).toBeNull()
  })
})

describe('the real photo behind the mascot', () => {
  const src = '/api/people/photo/a.webp'
  const person = { ...member, photo: { src } }
  const photo = () => document.querySelector(`img[src="${src}"]`)
  const button = () => screen.getByRole('button', { name: 'Show the photo of Asha Example' })
  /** The code for it comes on its own. */
  const ready = () => screen.findByRole('button', { name: 'Show the photo of Asha Example' })
  const load = () => fireEvent.load(photo()!)

  test.each([
    ['MemberCard', MemberCard],
    ['TeamCard', TeamCard],
  ])('%s loads it only when somebody points at the mascot', async (_, Card) => {
    render(<Card member={person} />)
    await ready()
    expect(photo()).toBeNull()
    fireEvent.pointerEnter(button().parentElement!, { pointerType: 'mouse' })
    // It stays out of sight until it is there, so nothing blinks.
    expect(photo()?.getAttribute('aria-hidden')).toBe('true')
    load()
    expect(screen.getByAltText('Photo of Asha Example').getAttribute('aria-hidden')).toBe('false')
    fireEvent.pointerLeave(button().parentElement!, { pointerType: 'mouse' })
    expect(photo()?.getAttribute('aria-hidden')).toBe('true')
  })

  test('the keyboard shows it with focus and hides it with Enter', async () => {
    render(<TeamCard member={person} />)
    await ready()
    await userEvent.tab()
    expect(button().getAttribute('aria-pressed')).toBe('true')
    await userEvent.keyboard('{Enter}')
    expect(button().getAttribute('aria-pressed')).toBe('false')
  })

  test('a tap switches it on and off, and a click of the mouse does not hide it', async () => {
    render(<TeamCard member={person} />)
    await ready()
    const press = (pointerType: string) => {
      fireEvent.pointerEnter(button().parentElement!, { pointerType })
      fireEvent.pointerDown(button(), { pointerType })
      fireEvent.click(button(), { detail: 1 })
      return button().getAttribute('aria-pressed')
    }
    expect([press('touch'), press('touch')]).toEqual(['true', 'false'])
    expect([press('mouse'), press('mouse')]).toEqual(['true', 'true'])
  })

  test('without a photo there is nothing to press', () => {
    render(<TeamCard member={member} />)
    expect(screen.queryByRole('button')).toBeNull()
  })
})
