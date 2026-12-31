'use client'

import { useEffect, useRef, useState } from 'react'
import type { ActionResult } from './action-result'
import { formValues, type FormValues } from './form-values'
import { inTime } from './in-time'
import { changedKeys, mergeEdits } from './merge-edits'

/** What an action answers after a save. `current` is what the server holds now, mine or theirs. */
export type Saved<T> = { saved: boolean; version: number; current: T }

/**
 * For a form that two people can have open at once. The database refuses an old version. Then the
 * form starts again with both changes in it, and the person looks at it before the next save.
 *
 * Put `form` on an element inside the `Form`, and give the `Form` `key={round}`.
 * `read` turns the values of the form into what the action takes.
 */
export function useEditing<T extends Record<string, unknown>>({
  loaded,
  version,
  read,
}: {
  loaded: T
  version: number
  read: (values: FormValues) => T
}) {
  const [state, setState] = useState({
    round: 0,
    values: loaded,
    both: null as (keyof T & string)[] | null,
  })
  const form = useRef<HTMLDivElement>(null)
  const known = useRef({
    loaded,
    version,
    /** The last words that this form did not send itself. */
    theirs: loaded,
    first: loaded,
    before: [] as (keyof T & string)[],
    /** Sent, but the answer never came. The server can hold them. */
    lost: [] as T[],
  })
  const queue = useRef<Promise<unknown>>(Promise.resolve())

  // The form writes some values in its own way, so it is asked before anybody types. Next runs this
  // again for a page that somebody comes back to, and there they typed already.
  const asked = useRef(-1)
  useEffect(() => {
    const element = form.current?.closest('form')
    if (!element || asked.current === state.round) return
    asked.current = state.round
    known.current.first = read(formValues(element))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.round])

  /**
   * One after the other, so a save never meets an older one of the same person. A `quiet` save runs
   * while somebody types: when somebody else was faster, the form stays as it is.
   */
  function save<More extends object>(
    values: FormValues,
    send: (mine: T, version: number) => Promise<ActionResult<Saved<T> & More>>,
    quiet = false,
  ) {
    const turn = queue.current.then(() => saveNow(read(values), send, quiet))
    queue.current = turn.catch(() => {})
    return turn
  }

  async function saveNow<More extends object>(
    mine: T,
    sendIt: (mine: T, version: number) => Promise<ActionResult<Saved<T> & More>>,
    quiet: boolean,
  ) {
    const { loaded, theirs, first, before, lost } = known.current
    const send = (version: number) =>
      inTime(sendIt(mine, version)).catch((error: unknown) => {
        known.current.lost = [...lost, mine]
        throw error
      })
    let answer = await send(known.current.version)
    // No reason to ask anybody: something else about it changed, such as "close now", or my words
    // are there already because the answer to an earlier save got lost.
    if (answer.ok && !answer.data.saved) {
      const { current, version } = answer.data
      if ([loaded, mine, ...lost].some((one) => same(one, current))) answer = await send(version)
    }
    if (!answer.ok) return answer
    const { saved, current, version } = answer.data
    if (saved) {
      known.current = { loaded: current, version, theirs, first: mine, before: [], lost: [] }
      setState((now) => (now.both ? { ...now, both: null } : now))
      return answer
    }
    if (quiet) return answer
    const merged = mergeEdits({ loaded, theirs: current, first, mine, before })
    known.current = {
      loaded: current,
      version,
      theirs: current,
      first: merged.values,
      before: merged.iChanged,
      lost: [],
    }
    setState(({ round }) => ({ round: round + 1, values: merged.values, both: merged.both }))
    return answer
  }

  /**
   * Puts words back that were typed earlier on top of `base`, and joins them with what the form holds
   * `now`. When both changed the same part, the older words stand there, and the answer is `now` as
   * a copy of its own, so that nobody loses it.
   */
  function bring(mine: T, base: T, now: T): { words: T; base: T } | null {
    const { loaded, theirs } = known.current
    const { values, both, iChanged } = mergeEdits({ loaded: base, theirs: now, first: base, mine })
    const isOther = (key: keyof T & string, a: T, b: T) =>
      changedKeys({ [key]: a[key] }, { [key]: b[key] }).length > 0
    known.current = { ...known.current, first: values, before: changedKeys(loaded, values) }
    const byOthers = iChanged.filter(
      (key) => isOther(key, base, theirs) && isOther(key, mine, theirs),
    )
    setState(({ round }) => ({
      round: round + 1,
      values,
      both: byOthers.length > 0 ? byOthers : null,
    }))
    return both.some((key) => isOther(key, now, theirs)) ? { words: now, base: theirs } : null
  }

  /**
   * Another button changed something else about it, and that made one new version. When somebody else
   * saved in between, the form keeps its old one, and the next save finds their words.
   */
  function moved(version: number) {
    if (known.current.version === version - 1) known.current = { ...known.current, version }
  }

  /** The words that the server had when this work began. */
  const base = () => known.current.loaded

  return { ...state, form, save, bring, moved, base }
}

/** The server cuts spaces at the ends, and somebody can be in the middle of a sentence. */
const trimmed = <T extends Record<string, unknown>>(values: T) =>
  Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      typeof value === 'string' ? value.trim() : value,
    ]),
  )
const same = <T extends Record<string, unknown>>(a: T, b: T) =>
  changedKeys(trimmed(a), trimmed(b)).length === 0
