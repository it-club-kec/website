'use client'

import type { Route } from 'next'
import { type MouseEvent, type ReactNode, useEffect, useId, useRef } from 'react'
import { cx } from '@/lib/cx'
import { ButtonLink, IconButton } from '../button'

export type Notice = {
  id: number
  title: string
  message: string
  buttonLabel: string | null
  link: string | null
  startsAt: string
  endsAt: string
}

const storageKey = (id: number) => `notice-${id}`

/** Counts as seen when storage is switched off, so nobody meets the same pop-up on every page. */
function wasSeen(id: number) {
  try {
    return localStorage.getItem(storageKey(id)) !== null
  } catch {
    return true
  }
}

function markSeen(id: number) {
  try {
    localStorage.setItem(storageKey(id), 'seen')
  } catch {
    // Storage is full. The notice then opens again on the next visit.
  }
}

/** Opens by itself between its two times, until the person has closed it once. Never on top of another dialog. */
export function NoticeDialog({ notice, art }: { notice: Notice; art?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const words = useId()
  const { id, startsAt, endsAt } = notice

  useEffect(() => {
    const box = dialog.current
    const now = Date.now()
    if (!box || now < Date.parse(startsAt) || now >= Date.parse(endsAt)) return
    if (wasSeen(id)) return
    const open = () => {
      if (document.querySelector('dialog:modal')) return
      box.showModal()
      box.focus()
    }
    // After the opening of the first visit, not on top of it.
    const wait = 'first' in document.documentElement.dataset ? setTimeout(open, 1600) : open()
    // Next keeps the page you leave, hidden. A box left open there would block the next page.
    return () => {
      clearTimeout(wait ?? undefined)
      box.close()
    }
  }, [id, startsAt, endsAt])

  const dismiss = () => {
    markSeen(id)
    dialog.current?.close()
  }
  const dismissOutside = (event: MouseEvent) => {
    if (event.target === dialog.current) dismiss()
  }

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby={`${words}-title`}
      aria-describedby={`${words}-message`}
      onCancel={() => markSeen(id)}
      onClick={dismissOutside}
      className="m-auto max-h-[calc(100dvh-2.5rem)] w-[calc(100%-min(2.5rem,12.5vw))] max-w-160 border border-strong bg-surface text-default opacity-0 outline-none transition-[opacity,scale,overlay,display] transition-discrete duration-close backdrop:bg-scrim backdrop:opacity-0 backdrop:transition-[opacity,overlay,display] backdrop:transition-discrete backdrop:duration-close open:opacity-100 open:duration-open open:backdrop:opacity-100 motion-safe:not-open:scale-97 starting:open:opacity-0 motion-safe:starting:open:scale-97 starting:open:backdrop:opacity-0"
    >
      <NoticeCard notice={notice} art={art} words={words} onClose={dismiss} />
    </dialog>
  )
}

/** What is in the box. `stacked` keeps the look of a phone, for a narrow place on a wide screen. */
export function NoticeCard({
  notice: { title, message, buttonLabel, link },
  art,
  words,
  onClose,
  stacked = false,
}: {
  notice: Pick<Notice, 'title' | 'message' | 'buttonLabel' | 'link'>
  art?: ReactNode
  /** The start of the IDs of the title and the message. */
  words: string
  onClose?: () => void
  stacked?: boolean
}) {
  return (
    <div className={cx('flex flex-col', !stacked && 'tablet:flex-row')}>
      {art && (
        <div
          aria-hidden="true"
          className={cx(
            'grid shrink-0 place-items-center bg-subtle p-6',
            !stacked && 'tablet:w-62',
          )}
        >
          <div className={cx('aspect-6/5 w-full max-w-45', !stacked && 'tablet:max-w-50')}>
            {art}
          </div>
        </div>
      )}
      <div className="flex min-w-0 grow flex-col items-start gap-4 p-[min(1.5rem,7.5vw)]">
        <div className="flex w-full flex-wrap-reverse items-end justify-end gap-x-4">
          <h2 id={`${words}-title`} className="min-w-0 grow basis-32 type-heading-md">
            {title}
          </h2>
          <IconButton
            variant="ghost"
            size="md"
            icon="close"
            label="Close notice"
            onClick={onClose}
          />
        </div>
        <p id={`${words}-message`} className="text-muted">
          {message}
        </p>
        {link && buttonLabel && (
          <ButtonLink href={link as Route} size="md" onClick={onClose}>
            {buttonLabel}
          </ButtonLink>
        )}
      </div>
    </div>
  )
}
