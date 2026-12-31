'use client'

import { useState } from 'react'
import { createPortal } from 'react-dom'
import { coverKeys, coverLooks, coverTopics, type CoverKey } from '@/components/art/cover-keys'
import { Dialog } from '@/components/dialog'
import { SearchField } from '@/components/search-field'
import { TabPanels } from '@/components/tab-panels'
import { drawnCover } from '@/lib/picture'
import type { findPictures } from './actions'
import type { SitePicture } from './picture'
import { PicturePicker } from './picture-picker'
import { UploadForm } from './upload-form'

/**
 * Uploads a picture or takes one from Media, and with `onDrawing` offers the drawn covers too.
 * It hangs on the body, because its form cannot stand inside the form that needs the picture.
 */
export function PictureDialog({
  open,
  onClose,
  onPick,
  onDrawing,
  albumPhotos,
  file,
}: {
  open: boolean
  onClose: () => void
  onPick: (picture: SitePicture) => void
  onDrawing?: (key: CoverKey) => void
  /** Offers the photos of published albums too. */
  albumPhotos?: typeof findPictures
  /** Asks only for the words of this picture. */
  file?: File
}) {
  const [wasOpened, setWasOpened] = useState(false)
  if (open && !wasOpened) setWasOpened(true)
  if (!wasOpened) return null
  const pick = (picture: SitePicture) => {
    onPick(picture)
    onClose()
  }
  const drawing = (key: CoverKey) => {
    onDrawing?.(key)
    onClose()
  }
  return createPortal(
    <Dialog open={open} onClose={onClose} title={onDrawing ? 'Choose a cover' : 'Choose a picture'}>
      {file ? (
        <UploadForm onDone={pick} file={file} />
      ) : (
        <TabPanels
          label="Where it comes from"
          tabs={[
            ...(onDrawing ? [{ label: 'Drawings', panel: <Drawings onPick={drawing} /> }] : []),
            { label: 'Upload', panel: <UploadForm onDone={pick} /> },
            { label: 'Media', panel: <PicturePicker onPick={pick} /> },
            ...(albumPhotos
              ? [
                  {
                    label: 'Albums',
                    panel: <PicturePicker onPick={pick} albumPhotos={albumPhotos} />,
                  },
                ]
              : []),
          ]}
        />
      )}
    </Dialog>,
    document.body,
  )
}

export function drawingName(key: string) {
  const [, topic, look] = /^(.+)-(color|black)$/.exec(key) ?? []
  if (!topic || !look || !Object.hasOwn(coverTopics, topic)) return key
  const name = coverTopics[topic as keyof typeof coverTopics]
  return `${name}, ${coverLooks[look as keyof typeof coverLooks].toLowerCase()}`
}

function Drawings({ onPick }: { onPick: (key: CoverKey) => void }) {
  const [text, setText] = useState('')
  const wanted = text.trim().toLowerCase()
  const shown = coverKeys.filter((key) => drawingName(key).toLowerCase().includes(wanted))
  return (
    <div className="grid grid-cols-1 gap-4">
      <SearchField label="Search the drawings" name="drawing-search" onValue={setText} />
      <p role="status" className="text-muted empty:hidden">
        {shown.length === 0 && 'Nothing found. Try another word.'}
      </p>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(8rem,100%),1fr))] gap-3">
        {shown.map((key) => (
          <li key={key}>
            <button
              type="button"
              onClick={() => onPick(key)}
              className="grid w-full gap-1 border border-default bg-surface p-1 text-start hover:border-strong"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={drawnCover(key).src}
                alt=""
                width={384}
                height={216}
                loading="lazy"
                className="w-full"
              />
              <span className="px-1 type-body-sm">{drawingName(key)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
