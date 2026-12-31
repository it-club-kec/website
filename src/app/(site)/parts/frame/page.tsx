import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { Button, ButtonLink } from '@/components/button'
import { ErrorScreen, errorScreens } from '@/components/layout/error-screen'
import { Logo, Mark } from '@/components/layout/logo'
import { pages } from '@/components/layout/nav'
import { NoticeDialog } from '@/components/layout/notice-dialog'
import { PageTop } from '@/components/layout/page-top'
import { SectionHeading } from '@/components/layout/section-heading'
import { StateMessage } from '@/components/layout/state-message'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { BreakButton } from './break-button'

export const metadata: Metadata = { title: 'Page frame', robots: { index: false } }

const messages = [
  { title: 'Nothing here yet', text: 'Add the first one and it shows up here.', action: 'Add one' },
  {
    title: 'No results',
    text: 'Try a shorter word or check the spelling.',
    action: 'Clear search',
  },
  { title: 'Almost there', text: 'This takes a few seconds.' },
  { title: 'That did not work', text: 'Your text is saved. Try again.', action: 'Try again' },
  { title: 'You did it', text: 'Everything is saved.', action: 'Continue' },
]

const secondButton: Partial<Record<keyof typeof errorScreens, ReactNode>> = {
  'not-found': 'Search',
  'not-allowed': 'Log in',
}
const mainButton: Partial<Record<keyof typeof errorScreens, ReactNode>> = {
  'not-found': 'Go home',
  'not-allowed': 'Go home',
  'logged-out': 'Log in',
  'old-link': 'Get a new link',
}

const kinds = Object.keys(errorScreens) as (keyof typeof errorScreens)[]

/** Stands where the yak will be, so the space around the words can be compared with Figma. */
const slot = <div className="size-full border border-dashed border-control" />

export default function FramePartsPage() {
  return (
    <>
      <PageTop
        title="Page frame"
        intro="The parts around every page. The notice opens once, then stays away."
      >
        <div className="flex flex-wrap items-center gap-4">
          <ThemeToggle />
          <BreakButton />
        </div>
      </PageTop>
      <PageTop
        mark
        title="The people behind it"
        intro="Fourteen students plan the events, build the tools and answer your questions."
      />
      <PageTop
        tone="dark"
        mark
        trail={[pages.home, pages.guides]}
        title="Your first CTF"
        intro="Eight minutes. You need a laptop and a terminal."
      />
      <PageTop
        tone="brand"
        mark
        title="Build your first website"
        intro="Make one page, style it and put it online before lunch."
      />
      <PageTop
        tone="dark"
        title="We learn by making things"
        intro="KEC IT Club is run by students at Kathmandu Engineering College."
        aside={
          <div className="h-50 w-44 max-w-full shrink-0 tablet:h-65 tablet:w-58 desktop:h-95 desktop:w-84">
            {slot}
          </div>
        }
      />
      <section className="page-width section-space grid grid-cols-1 gap-10">
        <SectionHeading
          title="Section title"
          link={{ label: 'See all', href: pages.events.href }}
        />
        <div className="flex flex-wrap items-end gap-10">
          <Logo className="w-36 max-w-full" />
          <Logo layout="lockup" className="w-48 max-w-full" />
          <Mark className="w-18" />
        </div>
        <div className="flex flex-wrap justify-center gap-10 bg-subtle p-6">
          {messages.map(({ title, text, action }) => (
            <div key={title} className="w-full max-w-100">
              <StateMessage heading="h3" title={title} text={text} art={slot}>
                {action && <Button>{action}</Button>}
              </StateMessage>
            </div>
          ))}
        </div>
      </section>
      {kinds.map((kind) => (
        <ErrorScreen key={kind} kind={kind} heading="h2" art={slot}>
          <Button iconAfter="arrow-forward">{mainButton[kind] ?? 'Try again'}</Button>
          {kind !== 'short-break' && (
            <ButtonLink href={pages.home.href} variant="secondary">
              {secondButton[kind] ?? 'Go home'}
            </ButtonLink>
          )}
        </ErrorScreen>
      ))}
      <NoticeDialog
        art={slot}
        notice={{
          id: 0,
          title: 'Dristi sign-up is open',
          message: 'Teams of up to four. Sign up before 20 January.',
          buttonLabel: 'Sign up',
          link: '/dristi',
          startsAt: '2026-01-01T00:00:00Z',
          endsAt: '2099-01-01T00:00:00Z',
        }}
      />
    </>
  )
}
