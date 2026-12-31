import { BackLink } from '@/components/back-link'
import { sectionsFor } from '@/components/dashboard/sections'
import { Sidebar } from '@/components/dashboard/sidebar'
import { SkipLink } from '@/components/layout/site-frame'
import { ForgetCheckIns } from '@/features/check-in/forget'
import { CertificatesRight } from '@/features/certificates/may-see'
import { SweepCopies } from '@/features/posts/sweep'
import { stepsAround } from '@/features/tour/steps/around'
import { TourProvider } from '@/features/tour/tour'
import { enter } from '@/lib/auth/enter'
import { isAllowed } from '@/lib/auth/staff'

export const instant = false

/** The frame. It checks nothing for the pages: they stay when this does not run again, so each asks by itself. */
export default async function DashboardLayout({ children }: LayoutProps<'/dashboard'>) {
  const staff = await enter()
  return (
    <TourProvider around={stepsAround(sectionsFor(staff))}>
      <div className="flex min-h-dvh bg-subtle">
        <SkipLink />
        <ForgetCheckIns />
        <SweepCopies />
        <Sidebar staff={staff} />
        <main
          id="content"
          tabIndex={-1}
          className="flex max-w-360 min-w-0 grow flex-col gap-5 p-[min(1rem,4vw)] outline-none tablet:gap-6 tablet:p-6 desktop:gap-8 desktop:px-10 desktop:pt-10 desktop:pb-16"
        >
          <BackLink look="words" />
          <CertificatesRight has={isAllowed(staff, { right: 'certificates' })}>
            {children}
          </CertificatesRight>
        </main>
      </div>
    </TourProvider>
  )
}
