'use client'

import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { FileUpload } from '@/components/file-upload'
import { ProgressBar } from '@/components/progress-bar'
import { useToast } from '@/components/toast'
import { uploadPicture } from '@/features/media/actions'
import { shrink } from '@/features/media/shrink'
import { beforeBack } from '@/lib/go-back'
import type { Problem } from '@/lib/action-result'
import { amount } from '@/lib/time'
import { addPhotos, createAlbum } from './actions'

const together = 5
/** The next photo would get the same answer. */
const stops = new Set<Problem>(['login', 'second_step', 'not_allowed', 'too_many'])
const lostWay = 'We could not reach the site. Check your internet and try again.'

type Missing = { name: string; why: string }

/** Takes many photos, one after the other. What is in the album stays, also when a later one fails. */
export function AlbumUpload({ album, event }: { album: number | null; event?: number }) {
  const say = useToast()
  const [run, setRun] = useState<{ done: number; of: number } | null>(null)
  const [missing, setMissing] = useState<Missing[]>([])
  const isGone = useRef(false)
  useEffect(() => {
    isGone.current = false
    return () => void (isGone.current = true)
  }, [])

  const isRunning = run !== null
  useEffect(() => {
    if (!isRunning) return
    const stay = (leaving: Event) => leaving.preventDefault()
    addEventListener('beforeunload', stay)
    addEventListener(beforeBack, stay)
    return () => {
      removeEventListener('beforeunload', stay)
      removeEventListener(beforeBack, stay)
    }
  }, [isRunning])

  async function upload(files: File[]) {
    setMissing([])
    setRun({ done: 0, of: files.length })
    const lost: Missing[] = []
    let to = album
    let ready: number[] = []
    let added = 0
    let sent = 0

    async function putIn() {
      if (ready.length === 0) return ''
      if (!to) {
        const made = await createAlbum({ event: event! })
        if (!made.ok) return made.message
        to = made.data.id
      }
      const answer = await addPhotos({ album: to, pictures: ready })
      if (!answer.ok) return answer.message
      added += answer.data.added
      sent += ready.length
      ready = []
      return ''
    }

    let stopped = ''
    try {
      for (const [index, file] of files.entries()) {
        if (isGone.current) break
        const small = await shrink(file)
        const answer = small && (await uploadPicture({ file: small, alt: '', bucket: 'gallery' }))
        if (answer?.ok) ready.push(answer.data.id)
        else if (answer && stops.has(answer.problem)) stopped = answer.message
        else lost.push({ name: file.name, why: answer?.message ?? 'We cannot open this file.' })
        if (ready.length === together) stopped ||= await putIn()
        if (stopped) break
        setRun({ done: index + 1, of: files.length })
      }
      stopped = (await putIn()) || stopped
    } catch {
      stopped = lostWay
    }
    const left = files.length - sent - lost.length
    if (stopped && left > 0) lost.push({ name: amount(left, 'photo', 'photos'), why: stopped })
    setMissing(lost)
    setRun(null)
    if (sent === 0) return
    say({
      message:
        added > 0
          ? `${amount(added, 'photo is', 'photos are')} in the album`
          : 'These photos were in the album already',
    })
  }

  return (
    <div data-tour="album-upload" className="grid grid-cols-1 gap-4">
      <FileUpload
        label="Drop all the photos here"
        name="files"
        hint="JPG, PNG or WebP. We make them smaller for you"
        accept="image/jpeg,image/png,image/webp"
        disabled={isRunning}
        onFiles={(files) => void upload(files)}
      />
      {run && (
        <ProgressBar
          label="Uploading. Keep this page open."
          value={run.done}
          max={run.of}
          text={`${run.done} of ${run.of}`}
        />
      )}
      {missing.length > 0 && (
        <Alert tone="danger" title="Some photos did not come in" live>
          <ul className="grid gap-1">
            {missing.map(({ name, why }, index) => (
              <li key={index} className="wrap-anywhere">
                {name}: {why}
              </li>
            ))}
          </ul>
        </Alert>
      )}
    </div>
  )
}
