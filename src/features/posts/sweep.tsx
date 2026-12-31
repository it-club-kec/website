'use client'

import { useEffect } from 'react'
import { hearOtherTabs, sweepCopies } from './device-copy'

/** On every visit of the dashboard: words that waited on this device for 30 days go. */
export function SweepCopies() {
  useEffect(() => {
    sweepCopies()
    hearOtherTabs()
  }, [])
  return null
}
