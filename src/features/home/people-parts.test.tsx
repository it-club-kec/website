import { render, screen } from '@testing-library/react'
import { connection } from 'next/server'
import { beforeEach, expect, test, vi } from 'vitest'
import { clubYear, clubYears } from '@/features/people/queries'
import { ClubLifeNow, TeamLater, TeamNow } from './people-parts'
import { clubLife } from './queries'

vi.mock('next/server', () => ({ connection: vi.fn() }))
vi.mock('./queries', () => ({ clubLife: vi.fn() }))
vi.mock('@/features/people/queries', () => ({ clubYear: vi.fn(), clubYears: vi.fn() }))

const off = new Error('The database is off')
const photo = {
  src: '/large.webp',
  small: '/small.webp',
  alt: 'People at a table',
  width: 1920,
  height: 1280,
}
const life = (id: number, slug?: string) => ({
  ...photo,
  id,
  album: slug ? { slug, title: slug } : null,
})

beforeEach(() => void vi.resetAllMocks())

test('without the database Home keeps its other parts: drawings for photos, and no team', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(clubLife).mockRejectedValue(off)
  vi.mocked(clubYears).mockRejectedValue(off)
  const { container } = render(await ClubLifeNow())
  expect(container.querySelectorAll('svg')).toHaveLength(3)
  expect(await TeamNow()).toBeNull()
  expect(log.mock.calls.flat().join()).toContain('home.people_unavailable')
})

test('people are read for each visit, so no photo gets into the prebuilt page', async () => {
  vi.mocked(connection).mockReturnValue(new Promise(() => {}))
  void ClubLifeNow()
  void TeamNow()
  await Promise.resolve()
  expect(connection).toHaveBeenCalledTimes(2)
  expect(clubLife).not.toHaveBeenCalled()
  expect(clubYears).not.toHaveBeenCalled()
  expect(clubYear).not.toHaveBeenCalled()
})

test('each photo says how wide it shows, so the big one is sharp and the small ones are light', async () => {
  vi.mocked(clubLife).mockResolvedValue([life(1, 'one'), life(2, 'two'), life(3)])
  render(await ClubLifeNow())
  const sizes = screen.getAllByRole('img').map((image) => image.getAttribute('sizes'))
  expect(sizes).toEqual([
    '(width >= 75rem) 846px, (width >= 48rem) 66vw, 100vw',
    '(width >= 75rem) 411px, (width >= 48rem) 33vw, 50vw',
    '(width >= 75rem) 411px, (width >= 48rem) 33vw, 50vw',
  ])
})

test('a photo of an album leads there, a picture of the site leads nowhere, and a free place has the mascot', async () => {
  vi.mocked(clubLife).mockResolvedValue([life(1, 'one'), life(2), null])
  const { container } = render(await ClubLifeNow())
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/gallery/one',
  ])
  expect(screen.getAllByRole('img')).toHaveLength(2)
  expect(container.querySelectorAll('svg[data-moves]')).toHaveLength(1)
})

test('while the team loads, its heading and link are there already', () => {
  render(<TeamLater />)
  screen.getByRole('heading', { name: 'Who runs the club' })
  expect(screen.getByRole('link', { name: 'Meet the team' }).getAttribute('href')).toBe('/team')
})
