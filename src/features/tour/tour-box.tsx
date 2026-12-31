'use client'

import { driver, type Driver } from 'driver.js/headless'
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Button, IconButton } from '@/components/button'
import { cx } from '@/lib/cx'
import { place, scrollTo } from './place'
import { marked, type Step } from './step'
import css from './tour-box.module.css'

/** driver.js knows which step is on and follows its element. The look, the focus and the dialog are ours. */
export function TourBox({ steps, onEnd }: { steps: readonly Step[]; onEnd: () => void }) {
  const id = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const buttons = useRef<HTMLDivElement>(null)
  const next = useRef<HTMLButtonElement>(null)
  const tour = useRef<Driver>(null)
  const end = useRef(onEnd)
  const [at, setAt] = useState(0)
  const step = steps[at]
  const isLast = at === steps.length - 1

  useEffect(() => {
    end.current = onEnd
  })

  // Before the effect that measures, because a closed dialog has no size.
  useLayoutEffect(() => {
    const shown = dialog.current
    const opener = document.activeElement
    const guide = driver({
      steps: steps.map((one) => ({ element: () => marked(one)[0] as Element })),
      skipMissingElement: true,
      onHighlighted: (_element, _step, { index = 0 }) => setAt(index),
      onElementMissing: () => guide.moveNext(),
      onDestroyed: (_element, _step, { reason }) => {
        if (reason !== 'api') end.current()
      },
    })
    tour.current = guide
    shown?.showModal()
    guide.drive()
    return () => {
      guide.destroy()
      shown?.close()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
      // Closing gave the focus back already, and a second focus does not scroll.
      if (document.activeElement === opener) opener?.scrollIntoView({ block: 'nearest' })
      if (document.activeElement === document.body) {
        document.getElementById('content')?.focus({ preventScroll: true })
      }
    }
  }, [steps])

  useLayoutEffect(() => {
    if (!step) return
    let isOver = false
    const put = () => {
      const parts = marked(step)
      if (parts.length && frame.current && box.current) {
        place(parts, frame.current, box.current)
        const room = box.current.clientHeight
        box.current.toggleAttribute('data-tight', buttons.current!.offsetHeight > room / 4)
      }
      // A turned phone calls this several times before the next step is there.
      if (parts.length || isOver) return
      isOver = true
      tour.current?.moveNext()
    }
    const turn = () => {
      scrollTo(marked(step))
      put()
    }
    scrollTo(marked(step))
    if (box.current) box.current.scrollTop = 0
    put()
    // "Back" is gone on the first step, and the focus with it.
    if (!box.current?.contains(document.activeElement)) next.current?.focus({ preventScroll: true })
    const watcher = new ResizeObserver(put)
    for (const part of [document.body, ...marked(step)]) watcher.observe(part)
    addEventListener('resize', turn)
    addEventListener('scroll', put, { capture: true, passive: true })
    return () => {
      watcher.disconnect()
      removeEventListener('resize', turn)
      removeEventListener('scroll', put, { capture: true })
    }
  }, [step])

  if (!step) return null

  const goOn = () => tour.current?.moveNext()
  const goBack = () => tour.current?.hasPreviousStep() && tour.current.movePrevious()

  function move({ key }: KeyboardEvent) {
    if (key === 'ArrowRight' && !isLast) goOn()
    if (key === 'ArrowLeft') goBack()
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-text`}
      onCancel={(event) => {
        event.preventDefault()
        onEnd()
      }}
      onClose={({ currentTarget }) => {
        if (!currentTarget.open) onEnd()
      }}
      onKeyDown={move}
      className={css.tour}
    >
      <div ref={frame} className={css.frame} />
      <div ref={box} className={`${css.box} border border-default bg-raised`}>
        <div aria-live="polite" aria-atomic className="grid grid-cols-1 gap-3">
          {steps.length > 1 && (
            <p className="flex min-h-10 items-center type-label-sm text-muted tabular-nums">
              {at + 1} of {steps.length}
            </p>
          )}
          <h2
            id={`${id}-title`}
            className={cx('type-heading-sm wrap-anywhere', steps.length === 1 && css.besideClose)}
          >
            {step.title}
          </h2>
          <div id={`${id}-text`} className="type-body-md wrap-anywhere">
            {typeof step.text === 'string' ? (
              <p>{step.text}</p>
            ) : (
              <dl className="grid grid-cols-1 gap-2">
                {step.text.map(({ name, text }) => (
                  <div key={name}>
                    <dt className="type-label-lg">{name}</dt>
                    <dd className="text-muted">{text}</dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        </div>
        <div ref={buttons} className={`${css.buttons} flex flex-wrap justify-end gap-2`}>
          {at > 0 && (
            <Button variant="secondary" size="md" onClick={goBack}>
              Back
            </Button>
          )}
          <Button ref={next} size="md" onClick={goOn}>
            {isLast ? 'Done' : 'Next'}
          </Button>
        </div>
        <div className="absolute top-3 right-3">
          <IconButton
            variant="ghost"
            size="md"
            icon="close"
            label="Close the tour"
            onClick={onEnd}
          />
        </div>
      </div>
    </dialog>
  )
}
