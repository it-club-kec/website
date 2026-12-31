'use client'

import { useState } from 'react'
import { Button } from '@/components/button'

/** Shows the page for "Something broke". */
export function BreakButton() {
  const [broken, setBroken] = useState(false)
  if (broken) throw new Error('Broken on purpose')
  return (
    <Button variant="danger" onClick={() => setBroken(true)}>
      Break it
    </Button>
  )
}
