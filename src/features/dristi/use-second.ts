'use client'

import { useSyncExternalStore } from 'react'

let now = 0
let offset = 0
let timer: ReturnType<typeof setInterval> | undefined
const listeners = new Set<() => void>()

/** Many computers in a lab have a wrong clock. Ages and countdowns follow the clock of our server. */
export function setServerTime(time: number) {
  const next = time - Date.now()
  // The way through the network takes a different time each time. That is no reason to jump.
  if (Math.abs(next - offset) > 2_000) offset = next
}

function tick() {
  now = Date.now() + offset
  for (const tell of listeners) tell()
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (listeners.size === 1) {
    now = Date.now() + offset
    timer = setInterval(tick, 1000)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) clearInterval(timer)
  }
}

/** The time, every second. Zero in the HTML from the server. Only for small parts, because each second draws them again. */
export const useSecond = () =>
  useSyncExternalStore(
    subscribe,
    () => now,
    () => 0,
  )
