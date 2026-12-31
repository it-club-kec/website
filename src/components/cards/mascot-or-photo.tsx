'use client'

import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'
import type { RealPhoto } from '@/features/people/person'
import sweep from './mascot-or-photo.module.css'
import { stopHints, useHint } from './photo-hints'

/**
 * The mascot, and the real photo in its place while somebody points at it, reaches it with the keyboard or
 * presses it on a phone. `small` keeps to the corner, for a card that is a link.
 */
export function MascotOrPhoto({
  name,
  photo,
  small = false,
  children,
}: {
  name: string
  photo: RealPhoto
  small?: boolean
  children: ReactNode
}) {
  const [isWanted, setIsWanted] = useState(false)
  const [isLoaded, setIsLoaded] = useState(false)
  const [isShown, setIsShown] = useState(false)
  const pressedBy = useRef('')
  const card = useRef<HTMLDivElement>(null)
  const hint = useHint(card, !small)

  // The photo of a card on the screen is fetched when the browser has time, so it is there at once.
  useEffect(() => {
    const box = card.current
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } }
    if (!box || small || connection?.saveData || !('IntersectionObserver' in window)) return
    const watcher = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return
      watcher.disconnect()
      setIsWanted(true)
    })
    const wait = setTimeout(() => watcher.observe(box), 600)
    return () => {
      clearTimeout(wait)
      watcher.disconnect()
    }
  }, [small])

  const show = (next: boolean) => {
    if (next) {
      setIsWanted(true)
      stopHints()
    }
    setIsShown(next)
  }
  const point = (next: boolean) => (event: PointerEvent) =>
    event.pointerType !== 'touch' && show(next)
  const isVisible = isShown && isLoaded

  return (
    <div
      ref={card}
      className={cx('relative overflow-hidden', isVisible && sweep.shown, hint && sweep.talks)}
      onPointerEnter={point(true)}
      onPointerLeave={point(false)}
    >
      <div className={sweep.mascot}>{children}</div>
      {hint && (
        <span
          aria-hidden="true"
          data-theme="light"
          className={cx(
            sweep.bubble,
            'pointer-events-none absolute top-2 left-2 max-w-[62%] border-2 border-neutral-900 bg-neutral-0 px-3 py-1.5 type-label-md text-neutral-900',
          )}
        >
          {hint}
        </span>
      )}
      {isWanted && (
        <>
          <span aria-hidden="true" className={cx(sweep.sheet, sweep.dark)} />
          <span aria-hidden="true" className={cx(sweep.sheet, sweep.volt)} />
          <div className={cx(sweep.sheet, sweep.photo)}>
            <div className={sweep.still}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={photo.src}
                src={photo.src}
                alt={`Photo of ${name}`}
                aria-hidden={!isVisible}
                // Opened before it moves, or the first frames would wait for it.
                onLoad={({ currentTarget }) => {
                  const ready = () => setIsLoaded(true)
                  if (!currentTarget.decode) return ready()
                  // A busy phone can take long, and then a photo that is there should not wait.
                  setTimeout(ready, 300)
                  currentTarget.decode().then(ready, ready)
                }}
                className="bg-volt-100 object-cover"
              />
            </div>
          </div>
        </>
      )}
      <button
        type="button"
        aria-label={`Show the photo of ${name}`}
        aria-pressed={isShown}
        onPointerDown={(event) => {
          pressedBy.current = event.pointerType
          // A finger rests a moment before the press counts, and the photo is on its way by then.
          setIsWanted(true)
        }}
        onFocus={(event) => event.currentTarget.matches(':focus-visible') && show(true)}
        onBlur={() => show(false)}
        onClick={(event) => {
          // A mouse shows the photo by pointing. The keyboard has no pointer and sends a click of 0.
          if (event.detail === 0 || pressedBy.current !== 'mouse') show(!isShown)
        }}
        className={cx(
          'absolute outline-none focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-(--kec-border-focus)',
          small ? 'top-0 right-0 z-1 size-11' : 'inset-0',
        )}
      >
        <span
          className={cx(
            'absolute top-1.5 right-1.5 grid size-8 place-items-center border border-default bg-surface text-default transition-opacity duration-line',
            isVisible && !small && 'opacity-0',
          )}
        >
          <Icon name="photo-camera" />
        </span>
      </button>
    </div>
  )
}
