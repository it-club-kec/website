'use client'

import { useEffect, useRef } from 'react'
import { cx } from '@/lib/cx'
import { yakFile } from '@/lib/public-env'
import motion from '../motion/motion.module.css'

const file = yakFile('hello')
/** How far the pupils go, in units of the 400 wide drawing. More would leave the white of the eye. */
const reach = 10

/** One round of `.wave` in the CSS: two waves, then a long rest. */
const every = 9_000

/** The yak of Home, About and login. Its pupils follow the mouse. Without a mouse it looks ahead and blinks. It waves now and then, and when somebody points at it. */
export function WatchingYak({ className = 'w-full' }: { className?: string }) {
  const yak = useRef<SVGSVGElement>(null)
  const pupils = useRef<SVGGElement>(null)

  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    let onScreen = true

    function rest() {
      cancelAnimationFrame(frame)
      yak.current?.setAttribute('data-eyes', 'rest')
      if (pupils.current) pupils.current.style.translate = ''
    }
    function look({ clientX, clientY }: PointerEvent) {
      if (!onScreen || calm.matches) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (!yak.current || !pupils.current) return
        const { left, top, width, height } = yak.current.getBoundingClientRect()
        const x = clientX - left - width / 2
        const y = clientY - top - height * 0.43
        const scale = reach / Math.max(Math.hypot(x, y), width / 2)
        yak.current.setAttribute('data-eyes', 'watch')
        pupils.current.style.translate = `${x * scale}px ${y * scale}px`
      })
    }

    const watcher = new IntersectionObserver((entries) => {
      onScreen = entries.at(-1)?.isIntersecting ?? true
      if (!onScreen) rest()
    })
    if (yak.current) watcher.observe(yak.current)
    const page = document.documentElement
    addEventListener('pointermove', look, { passive: true })
    page.addEventListener('pointerleave', rest)
    return () => {
      rest()
      watcher.disconnect()
      removeEventListener('pointermove', look)
      page.removeEventListener('pointerleave', rest)
    }
  }, [])

  // Out of sight it stands still, so it costs nothing while people read on.
  useEffect(() => {
    const box = yak.current
    if (!box || !('IntersectionObserver' in window)) return
    const watcher = new IntersectionObserver((entries) => {
      box.toggleAttribute('data-away', !(entries.at(-1)?.isIntersecting ?? true))
    })
    watcher.observe(box)
    return () => watcher.disconnect()
  }, [])

  /** Starts the wave from its beginning, unless it waves already. */
  function wave() {
    const all = (yak.current?.getAnimations({ subtree: true }) ?? []).filter(
      (one) => one.effect?.getTiming().duration === every,
    )
    const isWaving = all.some(({ effect }) => (effect?.getComputedTiming().progress ?? 1) < 0.21)
    if (!isWaving) for (const one of all) one.currentTime = Number(one.effect?.getTiming().delay)
  }

  return (
    <svg
      ref={yak}
      onPointerEnter={wave}
      onClick={wave}
      viewBox="0 0 400 444"
      data-eyes="rest"
      aria-hidden="true"
      className={cx('h-auto overflow-visible yak-rim', className)}
    >
      <use href={`${file}#arm`} className={motion.wave} />
      <use href={`${file}#body`} />
      <g ref={pupils} className="transition-[translate] duration-toggle">
        <use href={`${file}#pupils`} />
      </g>
      <use href={`${file}#closed`} className={motion.closed} />
      <use href={`${file}#face`} />
      <use href={`${file}#other-arm`} className={motion.sway} />
      <use href={`${file}#marks`} className={motion.waveMarks} />
    </svg>
  )
}
