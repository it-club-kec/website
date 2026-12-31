'use client'

import { useState } from 'react'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { Form, SubmitButton } from '@/components/form'
import { HiddenValue } from '@/components/hidden-value'
import { useToast } from '@/components/toast'
import { findAlbumPhotos } from '@/features/gallery/actions'
import type { SitePicture } from '@/features/media/picture'
import { PictureDialog } from '@/features/media/picture-dialog'
import { saveClubLife } from './actions'
import { fillPlaces, lifePlaces } from './club-life'

type Place = SitePicture | null

/** The three places of "Life in the club". What is free shows the photo that Home takes by itself. */
export function ClubLifeForm({ chosen, latest }: { chosen: Place[]; latest: SitePicture[] }) {
  const say = useToast()
  const [places, setPlaces] = useState(chosen)
  const [open, setOpen] = useState<number | null>(null)
  const shown = fillPlaces(places, latest)

  /** A photo that stands in another place moves, because Home shows each one once. */
  const put = (at: number, picture: Place) =>
    setPlaces((now) =>
      now.map((old, place) => (place === at ? picture : old?.id === picture?.id ? null : old)),
    )

  return (
    <>
      <Form
        action={saveClubLife}
        onDone={() => say({ message: 'Home shows these photos now' })}
        actions={<SubmitButton>Save</SubmitButton>}
      >
        <ul className="grid grid-cols-1 gap-6 tablet:grid-cols-3">
          {lifePlaces.map((label, place) => {
            const picture = shown[place]
            const isChosen = Boolean(places[place])
            return (
              <li key={label} className="grid min-w-0 grid-cols-1 content-start gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 id={`place-${place}`} className="type-label-lg">
                    {label}
                  </h2>
                  <Badge tone={isChosen ? 'success' : 'neutral'}>
                    {isChosen ? 'Chosen' : 'Automatic'}
                  </Badge>
                </div>
                {picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={picture.small ?? picture.src}
                    alt={picture.alt}
                    width={picture.width}
                    height={picture.height}
                    className="aspect-4/3 w-full bg-subtle object-cover"
                  />
                ) : (
                  <p className="grid aspect-4/3 w-full place-items-center bg-surface p-4 text-center type-body-sm text-muted">
                    No photo yet, so the mascot stands here.
                  </p>
                )}
                <div
                  role="group"
                  aria-labelledby={`place-${place}`}
                  className="flex flex-wrap gap-2"
                >
                  <Button variant="secondary" size="md" icon="image" onClick={() => setOpen(place)}>
                    {isChosen ? 'Change' : 'Choose a photo'}
                  </Button>
                  {isChosen && (
                    <Button variant="ghost" size="md" onClick={() => put(place, null)}>
                      Use the latest
                    </Button>
                  )}
                </div>
                <HiddenValue name={`place${place + 1}`} value={String(places[place]?.id ?? '')} />
              </li>
            )
          })}
        </ul>
      </Form>
      <PictureDialog
        albumPhotos={findAlbumPhotos}
        open={open !== null}
        onClose={() => setOpen(null)}
        onPick={(picture) => open !== null && put(open, picture)}
      />
    </>
  )
}
