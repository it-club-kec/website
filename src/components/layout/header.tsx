import Link from 'next/link'
import { Suspense } from 'react'
import { cx } from '@/lib/cx'
import { BackLink, BackTo } from '../back-link'
import { ButtonLink, IconLink } from '../button'
import { ThemeToggle } from '../theme/theme-toggle'
import { Logo } from './logo'
import { Menu } from './menu'
import { pages } from './nav'
import { CurrentNavLinks, NavLinks } from './nav-links'

function HomeLink() {
  return (
    <Link
      href={pages.home.href}
      aria-label="KEC IT Club, home page"
      className="mr-auto min-w-0 transition-opacity desktop:mr-0 duration-hover active:opacity-80 active:duration-press"
    >
      <Logo className="w-27 max-w-full desktop:w-36" />
    </Link>
  )
}

/** Both sides take the same room, so the links stand in the middle. On a phone these boxes are not there. */
const side = 'contents desktop:flex desktop:min-w-fit desktop:flex-1 desktop:items-center'

/** A page whose address is only known later first shows the links without a mark, so the header is always in the HTML. */
function Links({ look, markCurrent }: { look: 'bar' | 'rows'; markCurrent: boolean }) {
  const plain = <NavLinks look={look} />
  return markCurrent ? (
    <Suspense fallback={plain}>
      <CurrentNavLinks look={look} />
    </Suspense>
  ) : (
    plain
  )
}

export function Header({ markCurrent = true }: { markCurrent?: boolean }) {
  return (
    <header className="flex min-h-16 border-b border-default bg-canvas desktop:min-h-20">
      <div className="mx-auto flex w-full max-w-360 flex-wrap items-center justify-end gap-x-1 py-1.5 pr-3 pl-5 tablet:gap-x-4 desktop:gap-x-3 desktop:pr-20 desktop:pl-20">
        <div className={cx(side, 'justify-start')}>
          {markCurrent ? (
            <Suspense fallback={<BackTo above={pages.home.href} look="icon" />}>
              <BackLink look="icon" />
            </Suspense>
          ) : (
            <BackTo above={pages.home.href} look="icon" />
          )}
          <HomeLink />
        </div>
        <nav aria-label="Main" className="max-desktop:hidden">
          <Links look="bar" markCurrent={markCurrent} />
        </nav>
        <div className={cx(side, 'justify-end gap-x-3')}>
          <IconLink
            href={pages.search.href}
            prefetch={false}
            variant="ghost"
            size="md"
            icon="search"
            label={pages.search.label}
            className="max-desktop:hidden"
          />
          <ThemeToggle />
          <ButtonLink
            href={pages.login.href}
            prefetch={false}
            variant="ghost"
            size="md"
            className="max-desktop:hidden"
          >
            {pages.login.label}
          </ButtonLink>
          <ButtonLink
            href={pages.join.href}
            prefetch={false}
            size="md"
            className="max-desktop:hidden"
          >
            Join the club
          </ButtonLink>
        </div>
        <Menu
          bar={
            <>
              <HomeLink />
              <ThemeToggle />
            </>
          }
        >
          <nav aria-label="Main">
            <Links look="rows" markCurrent={markCurrent} />
          </nav>
          <div className="grid gap-3 pt-6">
            <ButtonLink href={pages.join.href} prefetch={false}>
              Join the club
            </ButtonLink>
            <ButtonLink href={pages.login.href} prefetch={false} variant="secondary">
              {pages.login.label}
            </ButtonLink>
          </div>
        </Menu>
      </div>
    </header>
  )
}
