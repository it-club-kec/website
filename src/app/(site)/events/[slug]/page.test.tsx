import { render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import type { ShownEvent } from '@/features/events/queries'
import { siteSettings } from '@/features/site/queries'
import EventPage from './page'

const day = 24 * 60 * 60 * 1000
const inDays = (days: number) => new Date(Date.now() + days * day).toISOString()
const event: ShownEvent = {
  id: 1,
  version: 1,
  updatedAt: inDays(-1),
  slug: 'made-up',
  title: 'Made-up workshop',
  summary: 'Nobody can go there.',
  kind: 'workshop',
  place: 'Computer lab',
  startsAt: inDays(5),
  endsAt: inDays(6),
  cover: { src: '/art/covers/workshop.svg', width: 1200, height: 675, alt: '' },
  registration: {
    way: 'form',
    googleFormUrl: null,
    opensAt: null,
    closesAt: null,
    closedByHand: false,
    seatLimit: 40,
    seatsTaken: 0,
    waitingList: false,
  },
  blocks: [],
  schedule: [],
  arena: null,
  hasOwnTeams: false,
}

vi.mock('next/navigation', async (load) => ({
  ...(await load<typeof import('next/navigation')>()),
  useRouter: () => ({ bfcacheId: 'here' }),
}))
vi.mock('@/features/registration/actions', () => ({ registerForEvent: vi.fn() }))
vi.mock('@/features/events/queries', () => ({ eventBySlug: async () => event }))
vi.mock('@/features/dristi/queries', () => ({ currentFestival: vi.fn() }))
vi.mock('@/features/site/queries', () => ({ siteSettings: vi.fn() }))
vi.mock('@/features/site/moved', () => ({ MovedOrNotFound: () => null }))
vi.mock('@/lib/made-at', () => ({ madeAt: async () => Date.now() }))
vi.mock('@/lib/links', () => ({ siteLink: (path: string) => `https://club.example.test${path}` }))

test.each([true, false])(
  'the off switch of the site reaches the sign-up: on = %s',
  async (isOn) => {
    const discordUrl = 'https://discord.gg/made-up'
    vi.mocked(siteSettings).mockResolvedValue({
      registrationOn: isOn,
      joiningOpen: true,
      joiningOpensAt: null,
      joiningClosedText: '',
      discordUrl,
      flagsOn: true,
      certificatesOn: true,
      formsOn: true,
      place: '',
      socialName: '',
      answerTime: '',
    })
    const none = Promise.resolve({})
    render(await EventPage({ params: Promise.resolve({ slug: 'made-up' }), searchParams: none }))
    expect(screen.queryAllByRole('button', { name: 'Save my seat' })).toHaveLength(isOn ? 1 : 0)
    expect(screen.queryAllByText('Sign-up is switched off')).toHaveLength(isOn ? 0 : 1)
  },
)
