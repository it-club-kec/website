'use client'

import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { SearchField } from '@/components/search-field'
import { Spinner } from '@/components/spinner'
import { findPictures } from './actions'
import type { SitePicture } from './picture'

type Found = { pictures: SitePicture[]; more: boolean; problem?: string }

/** The pictures that are on the site already, with a search in their descriptions. */
export function PicturePicker({
  onPick,
  albumPhotos,
}: {
  onPick: (picture: SitePicture) => void
  /** Finds photos of albums, and then these show instead of the pictures of the site. */
  albumPhotos?: typeof findPictures
}) {
  const find = albumPhotos ?? findPictures
  const [text, setText] = useState('')
  const [found, setFound] = useState<Found | null>(null)
  const latest = useRef(0)

  useEffect(() => {
    const asked = ++latest.current
    const timer = setTimeout(
      async () => {
        const answer = await find({ text }).catch(() => null)
        if (asked === latest.current) setFound(toFound(answer))
      },
      text ? 300 : 0,
    )
    return () => clearTimeout(timer)
  }, [text, find])

  async function loadMore() {
    const asked = ++latest.current
    const answer = await find({ text, before: found?.pictures.at(-1)?.id }).catch(() => null)
    if (asked !== latest.current) return
    const next = toFound(answer)
    setFound((shown) => ({ ...next, pictures: [...(shown?.pictures ?? []), ...next.pictures] }))
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <SearchField
        label={albumPhotos ? 'Search by the name of the album' : 'Search in the descriptions'}
        name={albumPhotos ? 'album-search' : 'picture-search'}
        maxLength={100}
        onValue={setText}
      />
      <div role="status" className="empty:hidden">
        {!found && <Spinner />}
        {found && found.pictures.length === 0 && !found.problem && (
          <p className="text-muted">
            {text
              ? 'Nothing found. Try another word.'
              : albumPhotos
                ? 'No published album has photos yet.'
                : 'There are no pictures yet. Upload the first one.'}
          </p>
        )}
      </div>
      {found && found.pictures.length > 0 && (
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(8rem,100%),1fr))] gap-3">
          {found.pictures.map((picture) => (
            <li key={picture.id}>
              <button
                type="button"
                onClick={() => onPick(picture)}
                className="grid w-full gap-1 border border-default bg-surface p-1 text-start hover:border-strong"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={picture.small ?? picture.src}
                  alt=""
                  width={picture.width}
                  height={picture.height}
                  loading="lazy"
                  className="aspect-video w-full bg-subtle object-cover"
                />
                <span className="line-clamp-2 px-1 type-body-sm wrap-anywhere">{picture.alt}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {found?.problem && <Alert tone="danger" title={found.problem} live />}
      {found?.more && (
        <Button variant="secondary" size="md" onClick={loadMore} className="justify-self-start">
          Show more
        </Button>
      )}
    </div>
  )
}

function toFound(answer: Awaited<ReturnType<typeof findPictures>> | null): Found {
  if (answer?.ok) return answer.data
  const problem =
    answer?.message ?? 'We could not reach the site. Check your internet and try again.'
  return { pictures: [], more: false, problem }
}
