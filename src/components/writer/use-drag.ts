import { useEffect, useRef, useState, type PointerEvent } from 'react'

const edge = 80
const speed = 12

/**
 * Drags one of `rows` by its handle, with a mouse, a pen or a finger. Nothing moves until it is
 * let go: `to` is the row that it would stand in front of. Near the edge the page scrolls along.
 */
export function useDrag(rowsNow: () => Element[], onMove: (from: number, to: number) => void) {
  const [held, setHeld] = useState<{ from: number; to: number } | null>(null)
  const pointer = useRef(0)
  const from = held?.from

  const placeAt = (y: number) => {
    const rows = rowsNow()
    const below = rows.findIndex((row) => {
      const { top, height } = row.getBoundingClientRect()
      return y < top + height / 2
    })
    return below === -1 ? rows.length : below
  }

  useEffect(() => {
    if (from === undefined) return
    let frame = 0
    const scroll = () => {
      const y = pointer.current
      const by = y < edge ? -speed : y > innerHeight - edge ? speed : 0
      if (by) {
        window.scrollBy(0, by)
        setHeld((now) => now && { ...now, to: placeAt(y) })
      }
      frame = requestAnimationFrame(scroll)
    }
    frame = requestAnimationFrame(scroll)
    const stop = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setHeld(null)
    }
    window.addEventListener('keydown', stop, true)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('keydown', stop, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `placeAt` only reads the page
  }, [from])

  return {
    from,
    to: held && held.to !== held.from && held.to !== held.from + 1 ? held.to : undefined,
    handle: (index: number) => ({
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        pointer.current = event.clientY
        setHeld({ from: index, to: index })
      },
      onPointerMove: (event: PointerEvent) => {
        if (!held) return
        pointer.current = event.clientY
        const to = placeAt(event.clientY)
        if (to !== held.to) setHeld({ ...held, to })
      },
      onPointerUp: () => {
        if (!held) return
        setHeld(null)
        onMove(held.from, held.to)
      },
      onPointerCancel: () => setHeld(null),
    }),
  }
}
