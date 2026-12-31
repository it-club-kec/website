'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Icon } from '@/components/icon'
import { Menu, type MenuItem } from '@/components/menu'
import { useToast } from '@/components/toast'
import type { Picture } from '@/lib/picture'
import { useAction } from '@/lib/use-action'
import { orderPhotos, takeDownPhoto } from './actions'

export type AlbumPhoto = { id: number; waits: boolean; picture: Picture | null }

const moved = (ids: number[], from: number, to: number) => {
  const next = ids.filter((_, index) => index !== from)
  next.splice(to, 0, ids[from]!)
  return next
}

/** The photos in their order. The first one is the cover. */
export function AlbumPhotos({
  album,
  photos,
  isPublished,
}: {
  album: number
  photos: AlbumPhoto[]
  isPublished: boolean
}) {
  const say = useToast()
  const [goes, setGoes] = useState<{ photo: AlbumPhoto; number: number } | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const order = useAction(orderPhotos, undefined, ({ message }) => say({ message }))
  const takeDown = useAction(takeDownPhoto, () => {
    setIsOpen(false)
    say({ message: 'The photo is gone' })
  })
  const last = photos.length - 1

  function items(photo: AlbumPhoto, index: number): MenuItem[] {
    const to = (place: number) => () => {
      order.run({
        album,
        photos: moved(
          photos.map(({ id }) => id),
          index,
          place,
        ),
      })
      say({ message: place === 0 ? 'This photo is the cover now' : `Now photo ${place + 1}` })
    }
    return [
      ...(index > 0
        ? ([
            { label: 'Make it the cover', icon: 'image', onSelect: to(0) },
            { label: 'Move back', icon: 'arrow-back', onSelect: to(index - 1) },
          ] as const)
        : []),
      ...(index < last
        ? ([{ label: 'Move on', icon: 'arrow-forward', onSelect: to(index + 1) }] as const)
        : []),
      {
        label: 'Take it down',
        icon: 'delete',
        danger: true,
        onSelect: () => {
          setGoes({ photo, number: index + 1 })
          setIsOpen(true)
        },
      },
    ]
  }

  return (
    <>
      <ul
        aria-label="Photos in this album"
        data-tour="album-photos"
        className="grid grid-cols-2 gap-3 tablet:grid-cols-3"
      >
        {photos.map((photo, index) => (
          <li key={photo.id} className="relative">
            <Shown photo={photo} number={index + 1} />
            {photo.waits && isPublished && (
              <span className="absolute bottom-2 left-2">
                <Badge tone="warning">Hidden</Badge>
              </span>
            )}
            <div className="absolute top-2 right-2 bg-surface">
              <Menu
                label={`More for photo ${index + 1}`}
                size="sm"
                variant="secondary"
                items={items(photo, index)}
              />
            </div>
          </li>
        ))}
      </ul>
      <Dialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        title={`Take down photo ${goes?.number ?? ''}?`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={takeDown.pending}
              onClick={() => goes && takeDown.run({ photo: goes.photo.id })}
            >
              Take it down
            </Button>
          </>
        }
      >
        <p className="text-muted">
          We take it down. After that, it is gone from our site within an hour. A phone or computer
          that already showed it can keep its own copy for up to 30 days. You cannot undo this.
        </p>
        <p className="text-muted">
          The same file in other albums goes too. A copy that was cut or changed is another photo,
          so take it down as well.
        </p>
        {takeDown.message && <Alert tone="danger" title={takeDown.message} live />}
      </Dialog>
    </>
  )
}

function Shown({ photo: { picture }, number }: { photo: AlbumPhoto; number: number }) {
  if (!picture) {
    return (
      <span
        role="img"
        aria-label={`Photo ${number}. We cannot show it here.`}
        className="grid aspect-4/3 w-full place-items-center border border-default bg-surface text-muted"
      >
        <Icon name="image" size="lg" />
      </span>
    )
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={picture.small ?? picture.src}
      width={picture.width}
      height={picture.height}
      alt={[`Photo ${number}`, picture.alt].filter(Boolean).join(': ')}
      loading="lazy"
      className="aspect-4/3 w-full bg-surface object-cover"
    />
  )
}
