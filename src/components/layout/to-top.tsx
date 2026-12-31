'use client'

import { useEffect, useState } from 'react'
import { cx } from '@/lib/cx'
import { Icon } from '../icon'

/** Comes after one screen of scrolling. */
export function ToTop() {
  const [isShown, setIsShown] = useState(false)

  useEffect(() => {
    const check = () => setIsShown(scrollY > innerHeight)
    check()
    addEventListener('scroll', check, { passive: true })
    return () => removeEventListener('scroll', check)
  }, [])

  function goUp() {
    const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches
    scrollTo({ top: 0, behavior: isCalm ? 'instant' : 'smooth' })
    // The button hides, so the focus goes along to where the page starts.
    document.getElementById('content')?.focus({ preventScroll: true })
  }

  return (
    <button
      type="button"
      aria-label="Top of the page"
      onClick={goUp}
      className={cx(
        'fixed right-4 bottom-4 z-10 grid size-14 place-content-center justify-items-center border border-strong bg-surface type-label-sm text-default transition-[opacity,translate,visibility,background-color,color] duration-toggle hover:bg-primary hover:text-on-primary active:bg-primary-pressed active:text-on-primary motion-reduce:transition-none tablet:right-5 tablet:bottom-5 print:hidden',
        !isShown && 'invisible translate-y-2 opacity-0',
      )}
    >
      <Icon name="arrow-upward" />
      Top
    </button>
  )
}
