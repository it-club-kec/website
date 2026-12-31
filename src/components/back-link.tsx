'use client'

import type { Route } from 'next'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, type MouseEvent } from 'react'
import { pageAbove } from '@/lib/page-above'
import { ButtonLink, IconLink } from './button'

const isOpen = 'dialog[open], [popover]:popover-open, [aria-haspopup][aria-expanded="true"]'
const typing = 'input, textarea, select, [contenteditable="true"]'

/** Esc goes back, unless it has something else to do: close what is open, or leave a field. */
function useEscape(back: () => void) {
  const pressed = useEffectEvent((event: KeyboardEvent, wasOpen: boolean) => {
    const { key, target } = event
    if (key !== 'Escape' || event.defaultPrevented || event.repeat || event.isComposing) return
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    if (wasOpen || document.fullscreenElement) return
    const field = target instanceof HTMLElement && target.closest<HTMLElement>(typing)
    if (field) return field.blur()
    back()
  })
  useEffect(() => {
    let wasOpen = false
    // Asked before anybody else hears the key: some things are closed by the time it gets here.
    const first = () => {
      wasOpen = document.querySelector(isOpen) !== null
    }
    const last = (event: KeyboardEvent) => pressed(event, wasOpen)
    window.addEventListener('keydown', first, true)
    window.addEventListener('keydown', last)
    return () => {
      window.removeEventListener('keydown', first, true)
      window.removeEventListener('keydown', last)
    }
  }, [])
}

type Look = { look: 'icon' | 'words' }

/** Without JavaScript it leads to the page above. */
export function BackTo({ above, look }: Look & { above: string }) {
  const { push } = useRouter()
  // Every page has this link, so the rest of its code comes when it is used.
  const back = () => {
    const up = () => push(above as Route)
    import('@/lib/go-back').then(({ goBack }) => goBack(up), up)
  }
  useEscape(back)
  const link = {
    href: above as Route,
    prefetch: false,
    variant: 'ghost',
    size: 'md',
    icon: 'arrow-back',
    onClick: (event: MouseEvent) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return
      event.preventDefault()
      back()
    },
  } as const
  return look === 'icon' ? (
    <IconLink label="Back" className="-ml-3 desktop:hidden" {...link} />
  ) : (
    <ButtonLink className="-mb-2 -ml-4 self-start print:hidden" {...link}>
      Back
    </ButtonLink>
  )
}

/** "Back" on every page but the first one. It also makes Esc go back. */
export function BackLink({ look }: Look) {
  const above = pageAbove(usePathname())
  return above && <BackTo above={above} look={look} />
}
