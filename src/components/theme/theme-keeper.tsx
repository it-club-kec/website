'use client'

import { useLayoutEffect } from 'react'
import { startThemeIfMissing } from './theme-script'

/** Scripts in the head do not run in a page that Next draws in the browser: after notFound() and after an error. */
export function ThemeKeeper() {
  useLayoutEffect(startThemeIfMissing, [])
  return null
}
