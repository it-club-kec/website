import type { Metadata, Route } from 'next'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { ThemeToggle } from '@/components/theme/theme-toggle'
import { LogOutButton } from '@/features/account/log-out-button'
import { NameForm, PasswordForm } from '@/features/account/settings-forms'
import { AiToolsBox } from '@/features/ai/tools-box'
import { helperOf } from '@/lib/auth/rights'
import { anyStaff } from '@/lib/auth/staff'
import { aiIsOn } from '@/lib/db/ai'

export const metadata: Metadata = { title: 'Settings' }
export const instant = false

export default staffPage(anyStaff, async ({ staff: { userId, name, email, role, hasApp } }) => (
  <>
    <PageHead
      title="Settings"
      text="This is your own account. Admins see your name, email and role."
    />
    <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[59fr_41fr]">
      <div className="grid grid-cols-1 gap-6">
        <Box title="My profile">
          <p className="type-body-md wrap-anywhere text-muted">You log in with {email}.</p>
          <NameForm name={name} />
        </Box>
        <Box title="Second step">
          {hasApp ? (
            <p className="type-body-md">
              Your authenticator app is set up. We ask for its code when you log in. If you lose
              your phone, {helperOf(role)} can reset this for you.
            </p>
          ) : (
            <>
              <p className="type-body-md">
                Add a code from your phone. Then a stolen password alone does not open your account.
              </p>
              <ButtonLink
                href={'/login/code?next=/dashboard/settings' as Route}
                variant="secondary"
                className="justify-self-start"
              >
                Set up the app
              </ButtonLink>
            </>
          )}
        </Box>
        {(await aiIsOn(role)) && <AiToolsBox />}
      </div>
      <div className="grid grid-cols-1 gap-6">
        <Box title="Password" id="password">
          <PasswordForm hasApp={hasApp} />
        </Box>
        <Box title="Look">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 type-body-lg">
            Light or dark
            <ThemeToggle />
          </div>
        </Box>
        <Box title="Devices">
          <LogOutButton me={userId} />
          <LogOutButton me={userId} everywhere />
        </Box>
      </div>
    </div>
  </>
))
