'use client'

import Link from 'next/link'
import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type ToggleEvent,
} from 'react'
import { cx } from '@/lib/cx'
import { Button, IconButton, type ButtonSize, type ButtonVariant } from './button'
import { Icon } from './icon'
import type { IconName } from './icon-names'
import type { Href } from './link'

export type MenuItem = { label: string; icon?: IconName; danger?: boolean } & (
  { onSelect: () => void; href?: undefined } | { href: Href; onSelect?: undefined }
)

const gap = 4
const edge = 8

/** Opens below the button, or above when there is more room. It never leaves the screen. `mayGoBeside`: a button much narrower than the list gets it on its right. */
function placeNextTo(button: HTMLElement, list: HTMLElement, mayGoBeside: boolean) {
  const spot = button.getBoundingClientRect()
  const { clientWidth, clientHeight } = document.documentElement
  // A closed popover has no size, so it is shown for a moment that is never drawn.
  Object.assign(list.style, { display: 'block', maxHeight: 'none' })
  const { offsetWidth: width, offsetHeight: height } = list
  list.style.display = ''

  if (mayGoBeside && spot.width < width / 2) {
    const left = Math.min(spot.right + gap, clientWidth - width - edge)
    Object.assign(list.style, {
      top: 'auto',
      bottom: `${Math.max(edge, clientHeight - spot.bottom)}px`,
      left: `${Math.max(edge, left)}px`,
      maxHeight: `${spot.bottom - edge}px`,
      transformOrigin: 'bottom left',
    })
    return
  }

  const below = clientHeight - spot.bottom - gap - edge
  const above = spot.top - gap - edge
  const goesUp = height > below && above > below
  const goesLeft = spot.left + width > clientWidth - edge
  const left = goesLeft ? spot.right - width : spot.left
  Object.assign(list.style, {
    top: goesUp ? 'auto' : `${spot.bottom + gap}px`,
    bottom: goesUp ? `${clientHeight - spot.top + gap}px` : 'auto',
    left: `${Math.max(edge, Math.min(left, clientWidth - width - edge))}px`,
    maxHeight: `${goesUp ? above : below}px`,
    transformOrigin: `${goesUp ? 'bottom' : 'top'} ${goesLeft ? 'right' : 'left'}`,
  })
}

/** A button that opens a list of actions. With `showLabel` the button has words, with `face` a picture and words of your own, otherwise an icon. `top` stands above the actions. */
export function Menu({
  label,
  items,
  icon = 'more-vert',
  showLabel = false,
  variant = 'ghost',
  size = 'md',
  face,
  top,
}: {
  label: string
  items: readonly MenuItem[]
  icon?: IconName
  showLabel?: boolean
  variant?: ButtonVariant
  size?: ButtonSize
  face?: ReactNode
  top?: ReactNode
}) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const startAtEnd = useRef(false)
  const [open, setOpen] = useState(false)

  const choices = () => [...(list.current?.querySelectorAll<HTMLElement>('[role=menuitem]') ?? [])]

  useEffect(() => {
    if (!open) return
    const close = ({ target }: Event) => {
      if (target !== list.current) list.current?.hidePopover()
    }
    window.addEventListener('scroll', close, { capture: true, passive: true })
    window.addEventListener('resize', close)
    return () => {
      window.removeEventListener('scroll', close, { capture: true })
      window.removeEventListener('resize', close)
    }
  }, [open])

  function beforeToggle({ newState, currentTarget }: ToggleEvent<HTMLDivElement>) {
    if (!button.current) return
    if (newState === 'open') placeNextTo(button.current, currentTarget, Boolean(face))
    else if (currentTarget.contains(document.activeElement)) {
      button.current.focus({ preventScroll: true })
    }
  }

  function toggled({ newState }: ToggleEvent<HTMLDivElement>) {
    setOpen(newState === 'open')
    if (newState === 'open') {
      choices()
        .at(startAtEnd.current ? -1 : 0)
        ?.focus()
      // Firefox counts with the smaller size that the list opens from, and stops before the end.
      if (startAtEnd.current && list.current) list.current.scrollTop = list.current.scrollHeight
    }
    startAtEnd.current = false
  }

  function openWithArrow(event: KeyboardEvent) {
    if (open || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return
    event.preventDefault()
    startAtEnd.current = event.key === 'ArrowUp'
    list.current?.showPopover()
  }

  function move(event: KeyboardEvent) {
    if (event.key === 'Tab') list.current?.hidePopover()
    const all = choices()
    const last = all.length - 1
    const now = all.findIndex((one) => one === document.activeElement)
    const next = {
      ArrowDown: now === last ? 0 : now + 1,
      ArrowUp: now === 0 ? last : now - 1,
      Home: 0,
      End: last,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    all[next]?.focus()
  }

  const trigger = {
    ref: button,
    popoverTarget: id,
    onKeyDown: openWithArrow,
    'aria-haspopup': 'menu',
    'aria-expanded': open,
  } as const

  return (
    <>
      {face ? (
        <button
          type="button"
          {...trigger}
          className="min-h-11 w-full bg-quiet text-start transition-colors duration-hover hover:bg-quiet-hover active:bg-quiet-pressed"
        >
          {face}
          <span className="sr-only">{label}</span>
        </button>
      ) : showLabel ? (
        <Button {...trigger} size={size} variant={variant} iconAfter="keyboard-arrow-down">
          {label}
        </Button>
      ) : (
        <IconButton {...trigger} size={size} variant={variant} icon={icon} label={label} />
      )}
      <div
        ref={list}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        onBeforeToggle={beforeToggle}
        onToggle={toggled}
        onKeyDown={move}
        className="fixed inset-auto m-0 w-60 max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain border border-default bg-raised py-1 text-default opacity-0 shadow-raised transition-[opacity,scale,overlay,display] transition-discrete duration-close open:opacity-100 open:duration-open starting:open:opacity-0 motion-safe:scale-97 motion-safe:open:scale-100 motion-safe:starting:open:scale-97"
      >
        {top}
        {items.map((item) => {
          const look = cx(
            'flex min-h-10 w-full items-center gap-3 px-3 py-2 text-start bg-quiet select-none hover:bg-quiet-hover active:bg-quiet-pressed focus-visible:-outline-offset-3 pointer-coarse:min-h-11',
            item.danger && 'text-danger',
          )
          const words = (
            <>
              {item.icon && <Icon name={item.icon} />}
              <span className="min-w-0 wrap-anywhere">{item.label}</span>
            </>
          )
          const shared = { role: 'menuitem', tabIndex: -1, className: look }
          return item.href ? (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => list.current?.hidePopover()}
              {...shared}
            >
              {words}
            </Link>
          ) : (
            <button
              key={item.label}
              type="button"
              onClick={() => {
                list.current?.hidePopover()
                item.onSelect?.()
              }}
              {...shared}
            >
              {words}
            </button>
          )
        })}
      </div>
    </>
  )
}
