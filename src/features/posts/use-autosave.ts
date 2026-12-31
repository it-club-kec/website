'use client'

import { unstable_rethrow } from 'next/navigation'
import { useEffect, useRef, useState, type RefObject } from 'react'
import { readNow } from '@/components/writer/writer'
import type { ActionResult } from '@/lib/action-result'
import { formValues, type FormValues } from '@/lib/form-values'
import { NoAnswer } from '@/lib/in-time'
import { beforeLogOut } from '@/lib/log-out-event'

type Options = {
  /** An element inside the form. */
  form: RefObject<HTMLElement | null>
  /** A new number means that the form started again. */
  round: number
  /** False when a button has to do it, such as for an article on the site. */
  isOn: boolean
  /** The form started with words that are not saved. */
  startsUnsaved: boolean
  /** Why the server cannot take these words yet, or null. */
  missing: (typed: FormValues) => string | null
  store: (typed: FormValues) => Promise<ActionResult<{ saved: boolean }>>
  /** Keeps the words on this device. False when it cannot. */
  keep: (typed: FormValues) => boolean
  drop: () => void
}
/** `isMoved`: somebody else was faster, and a button has to join the two. */
type Status = { words: string; isMoved?: boolean }

const onDevice = 'Your changes are on this device only.'
const nowhere = 'Not saved yet. This device cannot keep a copy.'
/** After the last letter, and at the latest while somebody types on and on. */
const pause = 2_500
const longest = 10_000

/** Saves a few seconds after the typing stops. Until the server has the words, this device keeps them. */
export function useAutosave(options: Options) {
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })
  const [status, setStatus] = useState<Status | null>(null)
  /** For people who listen: "Saved" is said once, and again only after something else was said. */
  const [spoken, setSpoken] = useState<Status | null>(null)
  /** False after a copy did not work, for example because the person logged out in another tab. */
  const [isKept, setIsKept] = useState(true)
  const place = useRef(onDevice)
  const element = useRef<HTMLFormElement>(null)
  const saving = useRef<ReturnType<typeof setTimeout>>(undefined)
  const copying = useRef<ReturnType<typeof setTimeout>>(undefined)
  const waitsSince = useRef(0)
  const begun = useRef(-1)
  const done = useRef('')
  /** While a button saves, while this saves, and after somebody else was faster. */
  const isHeld = useRef(false)

  const read = () => (element.current ? formValues(element.current) : {})
  function show(next: Status) {
    setStatus(next)
    setSpoken(next)
  }

  function copy() {
    clearTimeout(copying.current)
    copying.current = undefined
    const typed = read()
    const { keep, drop, isOn, missing } = latest.current
    if (JSON.stringify(typed) === done.current) {
      drop()
      // Everything was taken back again.
      if (!isHeld.current) setStatus((now) => (now?.words === 'Saved' ? now : null))
      return
    }
    const works = keep(typed)
    setIsKept(works)
    place.current = works ? onDevice : nowhere
    if (isOn) return
    const why = missing(typed)
    show({ words: why ? `${place.current} ${why}` : place.current })
  }

  function later(wait = pause) {
    clearTimeout(saving.current)
    if (latest.current.isOn) saving.current = setTimeout(() => void saveNow(), wait)
  }

  function typed() {
    // Not started again by every letter, or somebody who never stops would have no copy.
    copying.current ??= setTimeout(copy, 1_000)
    waitsSince.current ||= Date.now()
    later(Math.max(0, Math.min(pause, waitsSince.current + longest - Date.now())))
  }

  async function saveNow() {
    if (isHeld.current || !latest.current.isOn) return
    waitsSince.current = 0
    element.current?.dispatchEvent(new Event(readNow))
    const sent = read()
    const json = JSON.stringify(sent)
    if (json === done.current) return
    const why = latest.current.missing(sent)
    if (why !== null) return show({ words: why ? `${place.current} ${why}` : place.current })
    isHeld.current = true
    setStatus({ words: 'Saving…' })
    try {
      const answer = await latest.current.store(sent)
      if (answer.ok && !answer.data.saved) {
        // Stays held: only the button joins two versions, when the person looks.
        return show({ words: 'Somebody else changed this.', isMoved: true })
      }
      isHeld.current = false
      if (answer.ok) return settled(json)
      if (answer.problem === 'too_many') later(60_000)
      // The error of a part, such as a question without an answer, says too little here.
      const [field, words] = Object.entries(answer.fields ?? {})[0] ?? []
      const isPart = !field || field.includes('.')
      const isHalf = answer.problem === 'invalid'
      const reason = isHalf ? 'Something is not filled in yet.' : answer.message
      show({ words: `${place.current} ${isHalf && !isPart ? words : reason}` })
    } catch (error) {
      isHeld.current = false
      unstable_rethrow(error)
      later(10_000)
      show({
        // Next sends one request after the other, so nothing goes out behind one that hangs.
        words:
          error instanceof NoAnswer
            ? `The site does not answer. ${place.current}${place.current === onDevice ? ' Load the page again.' : ''}`
            : `No connection. ${place.current}`,
      })
    }
  }

  function settled(json: string) {
    done.current = json
    if (JSON.stringify(read()) !== json) return typed()
    clearTimeout(copying.current)
    copying.current = undefined
    latest.current.drop()
    show({ words: 'Saved' })
  }

  const { form, round, startsUnsaved } = options
  useEffect(() => {
    element.current = form.current?.closest('form') ?? null
    const now = element.current
    if (!now) return
    // Next runs this again for a page that somebody comes back to. What was not saved is still not.
    if (begun.current !== round) {
      begun.current = round
      isHeld.current = false
      done.current = startsUnsaved ? '' : JSON.stringify(formValues(now))
    }
    if (JSON.stringify(formValues(now)) !== done.current) typed()
    const online = () => later(0)
    const hidden = () => document.visibilityState === 'hidden' && copy()
    now.addEventListener('input', typed)
    now.addEventListener('change', typed)
    window.addEventListener('online', online)
    window.addEventListener('pagehide', copy)
    window.addEventListener('beforeunload', copy)
    window.addEventListener(beforeLogOut, copy)
    document.addEventListener('visibilitychange', hidden)
    return () => {
      clearTimeout(saving.current)
      clearTimeout(copying.current)
      copying.current = undefined
      now.removeEventListener('input', typed)
      now.removeEventListener('change', typed)
      window.removeEventListener('online', online)
      window.removeEventListener('pagehide', copy)
      window.removeEventListener('beforeunload', copy)
      window.removeEventListener(beforeLogOut, copy)
      document.removeEventListener('visibilitychange', hidden)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the helpers only read refs
  }, [round])
  // Only when the whole page goes, and not when the form starts again with other words.
  useEffect(
    () => () => {
      if (element.current) copy()
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as above
    [],
  )

  return {
    status,
    spoken,
    isKept,
    /** Before a button saves. */
    hold() {
      clearTimeout(saving.current)
      isHeld.current = true
    },
    /** After a button saved, or with nothing when it could not. */
    release(saved?: FormValues) {
      isHeld.current = false
      if (saved) {
        settled(JSON.stringify(saved))
        // The button has its own message.
        setStatus(null)
        setSpoken(null)
      } else typed()
    },
  }
}
