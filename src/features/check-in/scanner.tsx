'use client'

import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { Button } from '@/components/button'
import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'

/** Loaded with the page and not with the first press, so it is there when the internet is not. */
const loadReader = () => import('qr/decode.js')

const pause = 120
/** So many pictures without a code mean that the last one is gone, and not just blurred. */
const gone = 5
/** Enough for a code that fills a third of the picture, and a cheap phone still keeps up. */
const widest = 720

const problems = {
  NotAllowedError:
    'The camera is not allowed here. Allow it in the settings of your browser, then load the page again.',
  NotFoundError: 'This device has no camera. Find the name in the list.',
  other: 'The camera does not start. Close other apps that use it, or find the name in the list.',
}

/**
 * While `paused`, the camera stays on, because iPhones ask again each time it starts. The picture never
 * gets `display: none`, because phones may stop a video that is not on the page.
 */
export function Scanner({ paused, onCode }: { paused: boolean; onCode: (text: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [state, setState] = useState<'off' | 'starting' | 'on'>('off')
  const [problem, setProblem] = useState('')
  const stream = useRef<MediaStream>(null)
  /** The person still holds their code up when staff press "Next person". It counts again once it was away. */
  const last = useRef({ text: '', misses: 0 })

  const title = useRef<HTMLHeadingElement>(null)
  const wasPaused = useRef(paused)
  useEffect(() => {
    // The button that was pressed is gone, and a keyboard or a screen reader would start at the top again.
    // Safari gives the focus of a pressed button to what is around it, not to the body.
    if (wasPaused.current && !paused && document.activeElement?.contains(title.current)) {
      title.current?.focus()
    }
    wasPaused.current = paused
  }, [paused])

  const stop = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop())
    stream.current = null
    setState('off')
  }, [])
  useEffect(() => {
    loadReader().catch(() => {})
    return stop
  }, [stop])

  async function start() {
    setProblem('')
    setState('starting')
    try {
      if (!navigator.mediaDevices) throw new DOMException('', 'NotFoundError')
      const camera = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      stream.current = camera
      // The phone takes the camera away, for example for a call.
      camera.getVideoTracks()[0]?.addEventListener('ended', stop)
      video.current!.srcObject = camera
      await video.current!.play()
      setState('on')
    } catch (error) {
      stop()
      const name = error instanceof DOMException ? error.name : ''
      setProblem(name in problems ? problems[name as keyof typeof problems] : problems.other)
    }
  }

  const found = useEffectEvent(onCode)
  const isReading = state === 'on' && !paused
  useEffect(() => {
    if (!isReading) return
    let isOver = false
    let timer: ReturnType<typeof setTimeout>
    const canvas = document.createElement('canvas')
    const pen = canvas.getContext('2d', { willReadFrequently: true })!
    void loadReader().then(({ default: read }) => {
      const look = () => {
        if (isOver) return
        const { videoWidth, videoHeight } = video.current!
        if (videoWidth > 0) {
          const scale = Math.min(1, widest / Math.max(videoWidth, videoHeight))
          canvas.width = Math.round(videoWidth * scale)
          canvas.height = Math.round(videoHeight * scale)
          pen.drawImage(video.current!, 0, 0, canvas.width, canvas.height)
          let text = ''
          try {
            text = read(pen.getImageData(0, 0, canvas.width, canvas.height))
          } catch {
            // No code in this picture. The next one comes in a moment.
          }
          if (text && text !== last.current.text) {
            last.current = { text, misses: 0 }
            return found(text)
          }
          last.current.misses = text ? 0 : last.current.misses + 1
          if (last.current.misses >= gone) last.current.text = ''
        }
        timer = setTimeout(look, pause)
      }
      look()
    })
    return () => {
      isOver = true
      clearTimeout(timer)
    }
  }, [isReading])

  return (
    <section
      data-theme="dark"
      aria-label="Scan a QR code"
      data-tour="scanner"
      className={cx(
        paused
          ? 'invisible sr-only'
          : 'grid min-w-0 grid-cols-1 content-center justify-items-center gap-6 bg-surface p-[min(3rem,7.5vw)] text-center text-default',
      )}
    >
      <div className="relative grid aspect-square w-full max-w-60 place-items-center overflow-clip border-4 border-(--kec-bg-brand)">
        <Icon name="qr-code-2" className="size-24! text-muted" />
        <video
          ref={video}
          muted
          autoPlay
          playsInline
          aria-label="Picture of the camera"
          className={cx('absolute inset-0 size-full object-cover', state === 'off' && 'invisible')}
        />
      </div>
      <div className="grid gap-2">
        <h2 ref={title} tabIndex={-1} className="type-heading-sm outline-none">
          Point at the QR code
        </h2>
        <p className="type-body-sm text-muted">
          It is in their email. No code? Find the name in the list.
        </p>
      </div>
      {state !== 'on' && (
        <Button size="md" icon="photo-camera" loading={state === 'starting'} onClick={start}>
          Start the camera
        </Button>
      )}
      <p role="alert" className="type-body-sm empty:hidden">
        {problem}
      </p>
    </section>
  )
}
