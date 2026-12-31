'use client'

import { startTransition, useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import type { ActionResult } from '@/lib/action-result'
import { useAction } from '@/lib/use-action'
import { Alert } from '../alert'
import { ListSearch } from './list-search'

export type Found = { words: string; found: number; list: ReactNode }

/**
 * For a list of people. An action asks, so a name or an email never stands in the address, where logs
 * and the history of the browser would keep it. `most` is how many the action lists.
 */
export function PrivateSearch({
  label,
  most,
  find,
  children,
}: {
  label: string
  most: number
  find: (values: { words: string }) => Promise<ActionResult<Found>>
  children: ReactNode
}) {
  const [asked, setAsked] = useState({ words: '' })
  const [answer, setAnswer] = useState<Found>()
  // The found list may still be on its way. Outside of a transition React would hide the whole page for
  // that moment, and the field would lose its focus.
  const { run, pending, message } = useAction(find, (found: Found) =>
    startTransition(() => setAnswer(found)),
  )
  const last = useRef<unknown[]>([])

  const ask = useEffectEvent(() => {
    if (pending || !asked.words) return
    if (last.current[0] === asked && last.current[1] === children) return
    last.current = [asked, children]
    run(asked)
  })
  // New `children` mean that something changed on the server, so the found rows may be old too.
  useEffect(() => ask(), [asked, pending, children])

  const shown = asked.words ? answer : undefined
  const words = shown?.words ?? ''
  return (
    <ListSearch
      label={label}
      words={words}
      found={shown?.found}
      most={most}
      pending={pending || (!message && asked.words !== words)}
      onWords={(words) => setAsked({ words })}
    >
      {message && asked.words && <Alert tone="danger" title={message} live />}
      {shown?.list ?? children}
    </ListSearch>
  )
}
