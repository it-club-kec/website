'use client'

import { useLayoutEffect } from 'react'

const key = 'dristi-opening'
const skips = ['pointerdown', 'keydown', 'wheel', 'touchmove'] as const

/** Before the first paint, or people would see the eye open, close and open again. */
const play = `try{if(!localStorage.getItem('${key}')){localStorage.setItem('${key}','seen');document.documentElement.dataset.dristiOpening=''}}catch{}`

/** Lets the eye open once for each person. Any key, press or scroll ends it at once. */
export function Opening() {
  useLayoutEffect(() => {
    const page = document.documentElement
    try {
      // Someone who comes from another page of the site. There the script below does not run.
      if (!localStorage.getItem(key)) {
        localStorage.setItem(key, 'seen')
        page.dataset.dristiOpening = ''
      }
    } catch {
      return
    }
    const end = () => delete page.dataset.dristiOpening
    const timer = setTimeout(end, 950)
    for (const skip of skips) addEventListener(skip, end, { passive: true, once: true })
    return () => {
      clearTimeout(timer)
      end()
      for (const skip of skips) removeEventListener(skip, end)
    }
  }, [])
  return <script>{play}</script>
}
