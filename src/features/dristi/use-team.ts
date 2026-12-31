'use client'

import { useSyncExternalStore } from 'react'
import type { Arena, Team } from './arena'

/**
 * The name of the team of this device, so its row stands out without asking the server who is looking.
 * It proves nothing: only the cookie can send a flag, and no script can read that one.
 */
const keyOf = (arena: Arena) => `dristi-${arena}`
/** For a browser without storage: remembered until the page is loaded again. */
const memory = new Map<string, string>()
const listeners = new Set<() => void>()

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? memory.get(key) ?? null
  } catch {
    return memory.get(key) ?? null
  }
}

function write(key: string, text: string | null) {
  if (text) memory.set(key, text)
  else memory.delete(key)
  try {
    if (text) localStorage.setItem(key, text)
    else localStorage.removeItem(key)
  } catch {
    // Storage is full or switched off. Then `memory` has to do.
  }
  for (const tell of listeners) tell()
}

export const rememberTeam = (team: Team) => write(keyOf(team.arena), JSON.stringify(team))
export const forgetTeamHere = (arena: Arena) => write(keyOf(arena), null)

function subscribe(listener: () => void) {
  listeners.add(listener)
  addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    removeEventListener('storage', listener)
  }
}

function parse(text: string | null): Team | null {
  try {
    const team = JSON.parse(text ?? 'null') as Partial<Team> | null
    return typeof team?.id === 'number' && typeof team.name === 'string' ? (team as Team) : null
  } catch {
    return null
  }
}

/** Null on the server, and for the team of an older festival: `event` is the event of this page. */
export function useTeam(arena: Arena, event: number | undefined) {
  const text = useSyncExternalStore(
    subscribe,
    () => read(keyOf(arena)),
    () => null,
  )
  const team = parse(text)
  return team && team.event === event ? team : null
}
