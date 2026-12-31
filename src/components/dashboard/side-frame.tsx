'use client'

import { type ReactNode, useState } from 'react'
import { IconButton } from '../button'
import { foldCookie } from './fold-cookie'

/** From 1200 px a button folds the names away. The server reads the cookie, so the first paint is already right. */
export function SideFrame({
  folded: atFirst,
  top,
  children,
}: {
  folded: boolean
  top: ReactNode
  children: ReactNode
}) {
  const [folded, setFolded] = useState(atFirst)

  function change() {
    const year = 365 * 24 * 60 * 60
    document.cookie = `${foldCookie}=${folded ? 'no' : 'yes'}; path=/dashboard; max-age=${year}; samesite=lax`
    setFolded(!folded)
  }

  return (
    <header
      data-wide={folded ? undefined : ''}
      className="sticky top-0 flex h-dvh w-[min(3.5rem,17.5vw)] shrink-0 flex-col gap-1 overflow-y-auto border-r border-default bg-surface px-[min(0.375rem,2vw)] py-4 tablet:w-18 desktop:data-wide:w-66 desktop:data-wide:px-4 desktop:data-wide:py-6 print:hidden"
    >
      <div className="flex shrink-0 flex-col gap-1 desktop:in-data-wide:flex-row desktop:in-data-wide:items-center desktop:in-data-wide:justify-between desktop:in-data-wide:pb-4">
        {top}
        <IconButton
          variant="ghost"
          size="md"
          icon={folded ? 'left-panel-open' : 'left-panel-close'}
          label="Full menu"
          title={folded ? 'Show the names' : 'Show only icons'}
          aria-expanded={!folded}
          data-tour="menu-fold"
          className="h-11 w-full in-data-wide:w-11 max-desktop:hidden"
          onClick={change}
        />
      </div>
      {children}
    </header>
  )
}
