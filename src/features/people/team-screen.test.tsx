import { plainYak } from '@/components/art/yak-style'
import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { Member } from './person'
import { TeamScreen } from './team-screen'
import { yearName } from './year-name'

vi.mock('./queries', () => ({
  clubYears: async () => ['26-27', '25-26'].map((slug) => ({ slug, name: yearName(slug) })),
}))
vi.mock('@/features/joining/join-band', () => ({ JoinBand: () => null }))

const member = (id: number): Member => ({
  id,
  name: 'Test Person',
  title: 'Member',
  group: 'Lead',
  quote: null,
  yak: plainYak,
  photo: null,
  links: { github: null, linkedin: null, email: null },
})
const show = async (slug: string, members: Member[]) =>
  render(await TeamScreen({ team: { slug, name: yearName(slug), members } }))

test('the number of students shows only when it makes a sentence', async () => {
  for (const [members, start] of [
    [[member(1), member(2)], '2 students plan'],
    [[member(1)], 'Our students plan'],
    [[], 'Our students plan'],
  ] as const) {
    const { unmount } = await show('26-27', [...members])
    screen.getByText(new RegExp(`^${start}`))
    unmount()
  }
})

test('an older year says whose team it is and claims nothing about them', async () => {
  await show('25-26', [member(1)])
  screen.getByText('The team of ८२/८३, 2025/26.')
})

test('two people with the same name both have a card', async () => {
  const problems = vi.spyOn(console, 'error')
  await show('26-27', [member(1), member(2)])
  expect(screen.getAllByRole('heading', { name: 'Test Person' })).toHaveLength(2)
  expect(problems).not.toHaveBeenCalled()
})
