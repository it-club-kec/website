import { Suspense } from 'react'
import { pageMetadata } from '@/app/metadata'
import { Mark } from '@/components/layout/logo'
import { slim } from '@/features/dristi/arena'
import { dristiNow } from '@/features/dristi/queries'
import { RegisterScreen, RegisterWithAddress } from '@/features/dristi/register-screen'
import { siteSettings } from '@/features/site/queries'
import { madeAt } from '@/lib/made-at'

export const metadata = pageMetadata({
  title: 'Register a team',
  description: 'Register your team for Dristi. You do not need an account, only a team name.',
  path: '/dristi/register',
})

export default async function RegisterPage() {
  const [{ festival }, { registrationOn }, now] = await Promise.all([
    dristiNow(),
    siteSettings(),
    madeAt(),
  ])
  const props = {
    arenas: festival?.arenas.map(slim) ?? [],
    isOn: registrationOn,
    madeAt: now,
  }
  return (
    <div className="overflow-clip">
      <div className="relative page-width section-space">
        <Mark
          main="fill-(--kec-border-default)"
          accent="fill-(--kec-bg-brand)"
          className="pointer-events-none absolute top-105 -left-30 w-160 max-desktop:hidden"
        />
        <div className="relative grid grid-cols-1 gap-10 desktop:grid-cols-2 desktop:items-start desktop:gap-20">
          <div className="grid grid-cols-1 gap-6">
            <h1 className="type-display-xl">
              Register <br />a team
            </h1>
            <p className="max-w-120 type-body-lg text-muted">
              You do not need an account. You get a team code for the boards and the flags.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-6 border border-default bg-surface px-[min(1.25rem,5vw)] py-6 tablet:p-10">
            <Suspense fallback={<RegisterScreen {...props} />}>
              <RegisterWithAddress {...props} />
            </Suspense>
          </div>
        </div>
      </div>
    </div>
  )
}
