'use client'

import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react'
import { mostLetters, searchWords } from '@/lib/search-words'
import { Button } from '../button'
import { SearchField } from '../search-field'
import { EmptyBox } from './empty-box'

const pause = 300
const fields = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'

/**
 * The search above a list. `words` are those of the list that is shown now, and `onWords` asks for another.
 * Pages use it through `ListTools`, or through `PrivateSearch` when it finds people.
 */
export function ListSearch({
  label,
  words,
  found,
  most = Infinity,
  pending,
  onWords,
  filters,
  aside,
  children,
}: {
  label: string
  words: string
  /** Left out where only a later part of the list is shown. */
  found?: number
  /** How many of them are listed, when there are no pages. */
  most?: number
  pending: boolean
  onWords: (words: string) => void
  /** They take the newest words along. `onLeave` is for the moment when one is pressed. */
  filters?: (words: string, onLeave: () => void) => ReactNode
  /** Stands in front of the search, such as the choice of a month. */
  aside?: (words: string, onLeave: () => void) => ReactNode
  children: ReactNode
}) {
  const [typed, setTyped] = useState(words)
  const [asked, setAsked] = useState(words)
  const [seen, setSeen] = useState(words)
  const box = useRef<HTMLDivElement>(null)
  const wanted = searchWords(typed)

  // The Back button changes the words without this field.
  if (words !== seen) {
    setSeen(words)
    if (!pending && words !== asked) {
      setAsked(words)
      setTyped(words)
    }
  }

  function ask(next: string) {
    setAsked(next)
    onWords(next)
  }
  function clear() {
    setTyped('')
    ask('')
    box.current?.querySelector('input')?.focus()
  }

  const askLater = useEffectEvent(() => {
    // On a slow phone people type before this part works, and nobody told us.
    const there = box.current?.querySelector('input')?.value ?? typed
    if (there !== typed) setTyped(there)
    if (searchWords(there) !== asked) ask(searchWords(there))
  })
  useEffect(() => {
    const timer = setTimeout(() => askLater(), pause)
    return () => clearTimeout(timer)
  }, [wanted])

  useEffect(() => {
    const jump = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey) return
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return
      if (document.activeElement?.closest(fields)) return
      event.preventDefault()
      const field = box.current?.querySelector('input')
      field?.focus()
      field?.select()
    }
    document.addEventListener('keydown', jump)
    return () => document.removeEventListener('keydown', jump)
  }, [])

  const says = () => {
    if (found === undefined) return `More for “${words}”`
    return `${found > most ? `The first ${most} of ${found}` : found} found for “${words}”`
  }

  return (
    <>
      <div
        ref={box}
        className="flex flex-col gap-4 desktop:flex-row desktop:items-center desktop:justify-between"
      >
        {filters?.(wanted, () => setAsked(wanted))}
        <div className="flex w-full flex-col gap-4 tablet:flex-row desktop:w-auto desktop:shrink-0">
          {aside?.(wanted, () => setAsked(wanted))}
          <form
            role="search"
            className="w-full tablet:w-80 tablet:shrink"
            onSubmit={(event) => {
              event.preventDefault()
              ask(wanted)
            }}
          >
            <SearchField
              label={label}
              name="q"
              value={typed}
              onValue={setTyped}
              maxLength={mostLetters}
              autoComplete="off"
              aria-keyshortcuts="/"
            />
          </form>
        </div>
      </div>
      <p role="status" className="type-body-md wrap-anywhere text-muted empty:hidden">
        {pending ? <span aria-hidden>Searching…</span> : words && says()}
      </p>
      {words && found === 0 ? (
        <EmptyBox
          title="Nothing found"
          text={`Nothing here matches “${words}”. Try a shorter word${filters ? ', or look under All' : ''}.`}
        >
          <Button onClick={clear}>Show the whole list</Button>
        </EmptyBox>
      ) : (
        children
      )}
    </>
  )
}
