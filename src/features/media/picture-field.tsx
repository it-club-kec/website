'use client'

import { useId, useRef, useState } from 'react'
import type { CoverKey } from '@/components/art/cover-keys'
import { Button } from '@/components/button'
import { Help, type FieldBasics } from '@/components/field'
import { useField } from '@/components/form-context'
import { HiddenValue } from '@/components/hidden-value'
import { cx } from '@/lib/cx'
import { drawnCover, type Picture } from '@/lib/picture'
import type { SitePicture } from './picture'
import { drawingName, PictureDialog } from './picture-dialog'

type Chosen = SitePicture | null

/**
 * One picture of the site: upload it, take it from Media, or remove it. The form sends its ID as
 * `name`, or '' when there is none. Read it on the server with `pictureId` from `features/media/schema`.
 */
export function PictureField({
  picture = null,
  required,
  ...field
}: Omit<FieldBasics, 'required'> & {
  /** What is chosen now, from `picturesById`. */
  picture?: Chosen
  required?: boolean
}) {
  const [chosen, setChosen] = useState<Chosen>(picture)
  return (
    <>
      <PictureChooser {...field} picture={chosen} onChange={setChosen} />
      <HiddenValue name={field.name} value={String(chosen?.id ?? '')} required={required} />
    </>
  )
}

/** The same without a form: the page keeps the picture itself. */
export function PictureChooser({
  label,
  name,
  hint,
  error,
  className,
  picture,
  onChange,
}: Omit<FieldBasics, 'required'> & { picture: Chosen; onChange: (picture: Chosen) => void }) {
  const { id, help, aria } = useField({ name, hint, error })
  const [isOpen, setIsOpen] = useState(false)
  const choose = useRef<HTMLButtonElement>(null)
  return (
    <div
      role="group"
      aria-labelledby={id}
      className={cx('grid grid-cols-1 content-start gap-2', className)}
    >
      <p id={id} className="type-label-md">
        {label}
      </p>
      {picture && <Shown picture={picture} />}
      <div className="flex flex-wrap gap-2">
        <Button
          ref={choose}
          variant="secondary"
          size="md"
          icon="image"
          onClick={() => setIsOpen(true)}
          {...aria}
        >
          {picture ? 'Change' : 'Add a picture'}
        </Button>
        {picture && (
          <Button
            variant="ghost"
            size="md"
            onClick={() => {
              onChange(null)
              choose.current?.focus()
            }}
          >
            Remove
          </Button>
        )}
      </div>
      <Help {...help} />
      <PictureDialog open={isOpen} onClose={() => setIsOpen(false)} onPick={onChange} />
    </div>
  )
}

function Shown({ picture }: { picture: Picture }) {
  return (
    <figure className="grid grid-cols-1 gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={picture.small ?? picture.src}
        alt={picture.alt}
        width={picture.width}
        height={picture.height}
        className="max-h-64 w-full bg-subtle object-contain"
      />
      {picture.alt && (
        <figcaption aria-hidden className="type-body-sm wrap-anywhere text-muted">
          {picture.alt}
        </figcaption>
      )}
    </figure>
  )
}

/**
 * The cover of a post or an event: a drawing, or a picture of the site. The form sends `coverKey`
 * and `coverId` ('' while a drawing is chosen). `suggest` are the four drawings that stand below.
 */
export function CoverField({
  coverKey,
  picture = null,
  suggest,
  hint,
  onPicture,
}: {
  coverKey: string | null
  picture?: Chosen
  suggest: readonly CoverKey[]
  hint?: string
  /** Hears of a new picture at once, and null for a drawing, so a page can show it before the save. */
  onPicture?: (picture: Chosen) => void
}) {
  const labelId = useId()
  const { help, aria } = useField({ name: 'coverKey', hint })
  const [key, setKey] = useState(coverKey ?? suggest[0] ?? 'general-color')
  const [chosen, setChosen] = useState<Chosen>(picture)
  const [isOpen, setIsOpen] = useState(false)
  const choose = (next: Chosen) => {
    setChosen(next)
    onPicture?.(next)
  }
  const draw = (next: CoverKey) => {
    setKey(next)
    choose(null)
  }
  const cover = chosen ?? drawnCover(key)
  return (
    <div role="group" aria-labelledby={labelId} className="grid grid-cols-1 gap-4">
      <p id={labelId} className="type-label-md">
        Cover
      </p>
      <div className="grid gap-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cover.small ?? cover.src}
          alt={chosen ? chosen.alt : `Drawing: ${drawingName(key)}`}
          width={cover.width}
          height={cover.height}
          className="aspect-video w-full bg-subtle object-cover"
        />
        <div className="grid grid-cols-2 gap-2 tablet:grid-cols-4">
          {suggest.map((one) => (
            <button
              key={one}
              type="button"
              aria-label={drawingName(one)}
              aria-pressed={!chosen && one === key}
              onClick={() => draw(one)}
              className="border border-transparent p-0.5 hover:border-control aria-pressed:border-strong"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={drawnCover(one).src} alt="" width={384} height={216} className="w-full" />
            </button>
          ))}
        </div>
      </div>
      <Button
        variant="secondary"
        size="md"
        icon="image"
        onClick={() => setIsOpen(true)}
        className="justify-self-start"
        {...aria}
      >
        More covers
      </Button>
      <Help {...help} />
      <HiddenValue name="coverKey" value={key} />
      <HiddenValue name="coverId" value={String(chosen?.id ?? '')} />
      <PictureDialog
        open={isOpen}
        onClose={() => setIsOpen(false)}
        onPick={choose}
        onDrawing={draw}
      />
    </div>
  )
}
