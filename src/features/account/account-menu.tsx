'use client'

import type { ReactNode } from 'react'
import { Menu } from '@/components/menu'
import { useTour } from '@/features/tour/tour'
import { useLogOut } from './log-out-button'

/** `children` is what the button shows. */
export function AccountMenu({
  me,
  name,
  email,
  children,
}: {
  me: string
  name: string
  email: string
  children: ReactNode
}) {
  const { run, dialog } = useLogOut(me)
  const { start, around } = useTour()
  return (
    <>
      <Menu
        label="Account menu"
        face={children}
        top={
          <div className="mb-1 border-b border-default px-3 pt-2 pb-3 wrap-anywhere">
            <p className="type-label-lg">{name}</p>
            <p className="type-body-sm text-muted">{email}</p>
          </div>
        }
        items={[
          { label: 'My profile', icon: 'person', href: '/dashboard/settings' },
          { label: 'Password and security', icon: 'lock', href: '/dashboard/settings#password' },
          { label: 'Show me around', icon: 'help', onSelect: () => void start(around) },
          { label: 'View the site', icon: 'web', href: '/' },
          { label: 'Log out', icon: 'logout', onSelect: () => run({ everywhere: false }) },
        ]}
      />
      {dialog}
    </>
  )
}
