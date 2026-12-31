import type { Metadata } from 'next'
import { Box } from '@/components/dashboard/box'
import { staffPage } from '@/components/dashboard/staff-page'
import { TextLink } from '@/components/link'
import { settingsToEdit } from '@/features/site/setting-staff'
import { SettingsEditor } from '@/features/site/settings-editor'
import { SwitchList } from '@/features/site/switch-list'
import { isAdmin } from '@/lib/auth/rights'
import { sessionDb } from '@/lib/db/session'

export const metadata: Metadata = { title: 'Links and switches' }
export const instant = false

export default staffPage({ right: 'pages' }, async ({ staff }) => {
  const { words, version, on, aiFor, joiningOpen } = await settingsToEdit(await sessionDb())
  return (
    <>
      <SettingsEditor words={words} version={version} />
      {isAdmin(staff.role) && (
        <Box title="Switches">
          <p className="max-w-190 text-muted">
            For when something goes wrong. A switch works at once, and the site tells visitors that
            it is off.
          </p>
          <SwitchList on={on} aiFor={staff.role === 'super_admin' ? aiFor : undefined} />
          <p>
            Joining is {joiningOpen ? 'open' : 'closed'} right now.{' '}
            {staff.rights.includes('inbox') && (
              <TextLink look="inline" href="/dashboard/inbox/joining">
                {joiningOpen ? 'Close it in the inbox' : 'Open it in the inbox'}
              </TextLink>
            )}
          </p>
        </Box>
      )}
    </>
  )
})
