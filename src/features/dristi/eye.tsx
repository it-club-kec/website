'use client'

import { useEffect, useRef } from 'react'
import { cx } from '@/lib/cx'
import motion from './dristi.module.css'

/** How far each part goes, in units of the 640 wide drawing. The nearer one moves more, so the eye looks deep. */
const follow = (x: number, y: number) => ({
  translate: `calc(var(--x) * ${x}px) calc(var(--y) * ${y}px)`,
})
const part = 'transition-[translate] duration-toggle'

/** The eye of Dristi. On a computer it follows the mouse. Elsewhere it looks ahead and blinks. */
export function Eye({ className }: { className?: string }) {
  const eye = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return
    const calm = matchMedia('(prefers-reduced-motion: reduce)')
    const page = document.documentElement
    let frame = 0

    function show(x: number, y: number, eyes: string) {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        eye.current?.style.setProperty('--x', String(x))
        eye.current?.style.setProperty('--y', String(y))
        eye.current?.setAttribute('data-eyes', eyes)
      })
    }
    const rest = () => show(0, 0, 'rest')
    function look({ clientX, clientY }: PointerEvent) {
      const box = eye.current?.getBoundingClientRect()
      if (!box || box.bottom < 0 || calm.matches) return
      const near = (distance: number) => Math.max(-1, Math.min(1, distance / box.width))
      const x = near(clientX - box.left - box.width / 2)
      show(x, near(clientY - box.top - box.height / 2), 'watch')
    }

    addEventListener('pointermove', look, { passive: true })
    page.addEventListener('pointerleave', rest)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', look)
      page.removeEventListener('pointerleave', rest)
    }
  }, [])

  return (
    <svg
      ref={eye}
      viewBox="0 0 640 320"
      data-eyes="rest"
      aria-hidden="true"
      className={cx('h-auto overflow-visible [--x:0] [--y:0]', motion.lid, className)}
    >
      <g className={motion.eye}>
        <path d="M0 160 160 0h320l160 160-160 160H160Z" className="fill-(--kec-bg-brand)" />
        <path
          d="M274 50h92l64 64v92l-64 64h-92l-64-64v-92Z"
          style={follow(97.5, 22)}
          className={cx('fill-neutral-900', part)}
        />
        <path
          d="M298 110h44l28 28v44l-28 28h-44l-28-28v-44Z"
          style={follow(121, 31)}
          className={cx('fill-ember-400', part)}
        />
        <path
          d="M354 100h24v24h-24Z"
          style={follow(109, 25)}
          className={cx('fill-neutral-0', part)}
        />
      </g>
    </svg>
  )
}
