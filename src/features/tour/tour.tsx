'use client'

import { usePathname } from 'next/navigation'
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react'
import { useToast } from '@/components/toast'
import { canShow, type Step } from './step'

type Tour = {
  start: (steps: readonly Step[]) => Promise<void>
  /** The first tour, for this person's menu. */
  around: readonly Step[]
}
const TourContext = createContext<Tour>({ start: async () => {}, around: [] })
export const useTour = () => useContext(TourContext)

type Running = {
  Box: ComponentType<{ steps: readonly Step[]; onEnd: () => void }>
  steps: readonly Step[]
}

export function TourProvider({
  around,
  children,
}: {
  around: readonly Step[]
  children: ReactNode
}) {
  const say = useToast()
  const path = usePathname()
  const visit = useRef(0)
  const [running, setRunning] = useState<Running | null>(null)

  // Also after the browser's back button, and for a tour that was still loading.
  useEffect(
    () => () => {
      visit.current++
      setRunning(null)
    },
    [path],
  )

  async function start(steps: readonly Step[]) {
    const now = visit.current
    // On a phone the tour can start from the open menu, which would lie over everything.
    document.activeElement?.closest('dialog')?.close()
    try {
      const { TourBox } = await import('./tour-box')
      const shown = steps.filter(canShow)
      if (now === visit.current && shown.length) setRunning({ Box: TourBox, steps: shown })
    } catch {
      say({ message: 'The tour did not load. Check your connection and try again.' })
    }
  }

  return (
    <TourContext value={{ start, around }}>
      {children}
      {running && <running.Box steps={running.steps} onEnd={() => setRunning(null)} />}
    </TourContext>
  )
}
