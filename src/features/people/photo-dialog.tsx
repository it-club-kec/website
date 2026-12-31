'use client'

import { type PointerEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { FileUpload } from '@/components/file-upload'
import type { ActionResult } from '@/lib/action-result'
import { useAction } from '@/lib/use-action'
import {
  insidePhoto,
  newPhoto,
  type NewPhoto,
  type Part,
  photoSide,
  squareOf,
  wholePhoto,
} from './new-photo'

type Props = {
  open: boolean
  onClose: () => void
  onSave: (photo: NewPhoto) => Promise<ActionResult<unknown>>
}

/** Choose a file, choose the part, save. It stands outside of a form, because its fields are not part of one. */
export function PhotoDialog({ open, onClose, onSave }: Props) {
  return (
    <Dialog open={open} onClose={onClose} title="Real photo">
      <Steps onClose={onClose} onSave={onSave} />
    </Dialog>
  )
}

function Steps({ onClose, onSave }: Omit<Props, 'open'>) {
  const [image, setImage] = useState<ImageBitmap | null>(null)
  const [part, setPart] = useState(wholePhoto)
  const [problem, setProblem] = useState('')

  async function open(file: File | null) {
    setProblem('')
    if (!file) return
    try {
      setImage(await createImageBitmap(file))
      setPart(wholePhoto)
    } catch {
      setProblem('We cannot open this photo. Save it as a JPEG and choose it again.')
    }
  }

  if (!image) {
    return (
      <div className="grid grid-cols-1 gap-4">
        <p className="text-muted">
          Only with their yes. Visitors see it when they point at the mascot or tap it.
        </p>
        <FileUpload
          label="Choose or drop a photo"
          name="real-photo"
          accept="image/*"
          maxMegabytes={25}
          hint="One person, the face well lit"
          error={problem || undefined}
          onFile={open}
        />
      </div>
    )
  }
  return (
    <Crop
      image={image}
      part={part}
      onPart={setPart}
      onOther={() => setImage(null)}
      onSave={onSave}
      onClose={onClose}
    />
  )
}

const moves = [
  ['zoom', 'Closer', 1, 4],
  ['x', 'Left and right', 0, 1],
  ['y', 'Up and down', 0, 1],
] as const

function Crop({
  image,
  part,
  onPart,
  onOther,
  onSave,
  onClose,
}: {
  image: ImageBitmap
  part: Part
  onPart: (part: Part) => void
  onOther: () => void
} & Omit<Props, 'open'>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const from = useRef<{ x: number; y: number; part: Part } | null>(null)
  const change = (next: Partial<Part>) => onPart(insidePhoto(image, { ...part, ...next }))
  const { side } = squareOf(image, part)
  const { run, pending, message } = useAction(
    async () => onSave(await newPhoto(canvas.current!)),
    onClose,
  )

  const draw = (pen: CanvasRenderingContext2D) => {
    const { left, top } = squareOf(image, part)
    pen.imageSmoothingQuality = 'high'
    pen.clearRect(0, 0, photoSide, photoSide)
    pen.drawImage(image, left, top, side, side, 0, 0, photoSide, photoSide)
  }
  useEffect(() => {
    const pen = canvas.current?.getContext('2d')
    if (pen) draw(pen)
  })

  function drag(event: PointerEvent<HTMLElement>) {
    const start = from.current
    if (!start) return
    const pixels = side / event.currentTarget.clientWidth
    onPart(
      insidePhoto(image, {
        ...start.part,
        x: start.part.x - ((event.clientX - start.x) * pixels) / image.width,
        y: start.part.y - ((event.clientY - start.y) * pixels) / image.height,
      }),
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <p className="text-muted">
        Move the photo until the face is in the ring. The card cuts off the dark corner.
      </p>
      <div
        className="relative mx-auto w-full max-w-80 cursor-move touch-none overflow-hidden bg-subtle select-none"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          from.current = { x: event.clientX, y: event.clientY, part }
        }}
        onPointerMove={drag}
        onPointerUp={() => (from.current = null)}
        onPointerCancel={() => (from.current = null)}
      >
        <canvas
          ref={canvas}
          width={photoSide}
          height={photoSide}
          role="img"
          aria-label="The part of the photo that the card shows"
          className="block aspect-square w-full bg-volt-100"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-[14%] left-[27%] h-[56%] w-[46%] rounded-[50%] border-2 border-dashed border-neutral-0 outline-1 outline-neutral-900"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-scrim [clip-path:polygon(0_76.16%,23.84%_100%,0_100%)]"
        />
      </div>
      <div className="grid grid-cols-1 gap-3">
        {moves.map(([key, label, min, max]) => {
          const isStuck = key !== 'zoom' && side >= (key === 'x' ? image.width : image.height)
          return (
            <label
              key={key}
              className="grid grid-cols-[minmax(0,1fr)] items-center gap-x-4 type-label-md tablet:grid-cols-[8rem_minmax(0,1fr)]"
            >
              {label}
              <input
                type="range"
                min={min}
                max={max}
                step={0.01}
                value={part[key]}
                disabled={isStuck}
                onChange={(event) => change({ [key]: Number(event.target.value) })}
                className="h-11 w-full min-w-0 cursor-pointer accent-(--kec-action-primary-bg) disabled:cursor-default"
              />
            </label>
          )
        })}
      </div>
      <p role="alert" className="text-danger empty:hidden">
        {!pending && message}
      </p>
      <Buttons>
        <Button variant="secondary" disabled={pending} onClick={onOther}>
          Another photo
        </Button>
        <Button loading={pending} onClick={() => run()}>
          Save the photo
        </Button>
      </Buttons>
    </div>
  )
}

const Buttons = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-wrap justify-end gap-3 max-tablet:grid">{children}</div>
)
