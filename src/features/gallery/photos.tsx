'use client'

import { useEffect, useRef, useState, type TouchEvent } from 'react'
import { IconButton } from '@/components/button'
import { CardPicture } from '@/components/cards/card'
import { Modal } from '@/components/modal'
import type { Picture } from '@/lib/picture'

/** Shorter moves are a tap or a trembling finger. */
const swipeLength = 50

const looks = {
  first: {
    item: 'col-span-2 grid tablet:row-span-2',
    sizes: '(width >= 75rem) 846px, (width >= 48rem) 66vw, 100vw',
  },
  other: { item: 'grid', sizes: '(width >= 75rem) 411px, (width >= 48rem) 33vw, 50vw' },
}

/** Small photos, and the whole one after a press. */
export function Photos({ title, photos }: { title: string; photos: Picture[] }) {
  const [open, setOpen] = useState<number | null>(null)
  const photo = open === null ? undefined : photos[open]

  const turn = (by: number) =>
    setOpen((now) => (now === null ? null : (now + by + photos.length) % photos.length))
  const close = () => {
    setOpen(null)
    history.back()
  }

  useEffect(() => {
    if (!photo) return
    const wentBack = () => setOpen(null)
    const pressed = ({ key }: KeyboardEvent) => {
      if (key === 'ArrowLeft') turn(-1)
      if (key === 'ArrowRight') turn(1)
    }
    addEventListener('popstate', wentBack)
    addEventListener('keydown', pressed)
    return () => {
      removeEventListener('popstate', wentBack)
      removeEventListener('keydown', pressed)
    }
  })

  return (
    <>
      <ul className="grid grid-cols-2 gap-3 tablet:grid-cols-3 tablet:gap-6">
        {photos.map((picture, index) => {
          const { item, sizes } = looks[index === 0 ? 'first' : 'other']
          return (
            <li key={picture.src} className={item}>
              <button
                type="button"
                aria-label={[`Photo ${index + 1}`, picture.alt].filter(Boolean).join(': ')}
                onClick={() => {
                  // An entry of its own, so going back closes the photo and not the album.
                  history.pushState(null, '')
                  setOpen(index)
                }}
                className="grid cursor-zoom-in"
              >
                <CardPicture
                  picture={picture}
                  eager={index < 3}
                  sizes={sizes}
                  className="aspect-4/3 min-h-full w-full"
                />
              </button>
            </li>
          )
        })}
      </ul>
      <Modal
        open={Boolean(photo)}
        onClose={close}
        labelledBy="open-photo"
        className="size-full max-h-none max-w-none transition-[opacity,overlay,display]"
      >
        {photo && open !== null && (
          <OpenPhoto
            name={`${title}, ${open + 1} of ${photos.length}`}
            photo={photo}
            onClose={close}
            onTurn={photos.length > 1 ? turn : undefined}
          />
        )}
      </Modal>
    </>
  )
}

function OpenPhoto({
  name,
  photo,
  onClose,
  onTurn,
}: {
  name: string
  photo: Picture
  onClose: () => void
  onTurn?: (by: number) => void
}) {
  const from = useRef<{ x: number; y: number } | null>(null)

  // With two fingers the visitor zooms.
  const down = ({ touches }: TouchEvent) => {
    const first = touches.length === 1 && touches[0]
    from.current = first ? { x: first.clientX, y: first.clientY } : null
  }
  const up = ({ changedTouches }: TouchEvent) => {
    const last = changedTouches[0]
    if (!from.current || !last || (visualViewport?.scale ?? 1) > 1) return
    const right = last.clientX - from.current.x
    const isSwipe =
      Math.abs(right) > swipeLength && Math.abs(right) > Math.abs(last.clientY - from.current.y)
    if (isSwipe) onTurn?.(right > 0 ? -1 : 1)
  }

  return (
    <div
      data-theme="dark"
      onTouchStart={down}
      onTouchEnd={up}
      className="flex h-dvh flex-col justify-center-safe gap-6 overflow-y-auto bg-raised px-(--kec-layout-margin) py-4.5 text-default desktop:px-10"
    >
      <div className="flex items-center gap-4">
        <h2 id="open-photo" aria-live="polite" className="min-w-0 grow type-label-lg">
          {name}
        </h2>
        <IconButton icon="close" label="Close" onClick={onClose} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={photo.src}
        src={photo.src}
        width={photo.width}
        height={photo.height}
        alt={photo.alt || name}
        className="min-h-[min(10rem,50vw)] w-full object-contain"
      />
      {onTurn && (
        <div className="flex justify-center gap-3">
          <IconButton icon="arrow-back" label="Photo before" onClick={() => onTurn(-1)} />
          <IconButton icon="arrow-forward" label="Next photo" onClick={() => onTurn(1)} />
        </div>
      )}
    </div>
  )
}
