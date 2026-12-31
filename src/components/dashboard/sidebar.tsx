import { cookies } from 'next/headers'
import Link from 'next/link'
import { AccountMenu } from '@/features/account/account-menu'
import { reviewCounts } from '@/features/posts/review-queries'
import { roleNames, type Staff } from '@/lib/auth/staff'
import { cx } from '@/lib/cx'
import { YakPortrait } from '../art/yak-portrait'
import { Avatar } from '../avatar'
import { Logo, Mark } from '../layout/logo'
import { ThemeToggle } from '../theme/theme-toggle'
import { Drawer } from './drawer'
import { foldCookie } from './fold-cookie'
import { SectionLinks } from './section-links'
import { sectionsFor } from './sections'
import { SideFrame } from './side-frame'

function HomeLink({ rail }: { rail: boolean }) {
  return (
    <Link href="/" prefetch={false} aria-label="KEC IT Club, home page" className="min-w-0">
      {rail && <Mark className="mx-auto h-9 w-7.5 max-w-full desktop:in-data-wide:hidden" />}
      <Logo
        layout="lockup"
        className={rail ? 'hidden w-44 desktop:in-data-wide:block' : 'w-40 max-w-full'}
      />
    </Link>
  )
}

function Links({ staff, toReview, rail }: { staff: Staff; toReview: number; rail: boolean }) {
  const { name, email, role } = staff
  const links = sectionsFor(staff).map(({ label, href, also, icon }) => ({
    label,
    href,
    also,
    icon,
    waiting: href === '/dashboard/review' ? toReview : 0,
  }))
  return (
    <>
      <nav
        aria-label={rail ? 'Dashboard' : 'Menu'}
        className="min-h-24 grow overflow-y-auto overscroll-contain"
      >
        <SectionLinks links={links} rail={rail} />
      </nav>
      <div
        className={cx(
          'flex shrink-0 items-center gap-1 border-t border-default',
          rail
            ? 'flex-col-reverse pt-2 desktop:in-data-wide:flex-row desktop:in-data-wide:pt-4'
            : 'flex-wrap pt-4',
        )}
      >
        <div
          data-tour="account"
          className={cx(
            'min-w-0',
            rail ? 'w-full desktop:in-data-wide:w-auto desktop:in-data-wide:grow' : 'grow basis-40',
          )}
        >
          <AccountMenu me={staff.userId} name={name} email={email}>
            <span
              className={cx(
                'flex items-center gap-3',
                rail && 'justify-center desktop:in-data-wide:justify-start',
              )}
            >
              <Avatar art={<YakPortrait tone="volt" />} />
              <span
                className={cx(
                  'min-w-0 wrap-anywhere',
                  rail && 'sr-only desktop:in-data-wide:not-sr-only',
                )}
              >
                <span className="block type-label-lg">{name}</span>
                <span className="block type-body-sm text-muted">{roleNames[role]}</span>
              </span>
            </span>
          </AccountMenu>
        </div>
        <div data-tour="theme" className="flex">
          <ThemeToggle small className="p-2" />
        </div>
      </div>
    </>
  )
}

/** Names at 1200 px and up, unless the person folds them away. Below that a rail of icons, and a button that opens the names. */
export async function Sidebar({ staff }: { staff: Staff }) {
  const toReview = staff.rights.includes('publish') ? (await reviewCounts()).waiting : 0
  return (
    <SideFrame
      folded={(await cookies()).get(foldCookie)?.value === 'yes'}
      top={
        <>
          <HomeLink rail />
          <Drawer logo={<HomeLink rail={false} />}>
            <Links staff={staff} toReview={toReview} rail={false} />
          </Drawer>
        </>
      }
    >
      <Links staff={staff} toReview={toReview} rail />
    </SideFrame>
  )
}
