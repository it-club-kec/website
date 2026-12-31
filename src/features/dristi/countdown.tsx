'use client'

import { useLayoutEffect, useState, type ReactNode } from 'react'
import { formatDay, formatTime } from '@/lib/time'
import { cx } from '@/lib/cx'
import type { countOf } from './edition'
import { timeLeft } from './time-left'

const units = ['days', 'hours', 'minutes', 'seconds']

/**
 * A page can be minutes old, so its numbers are too. This writes the right ones before the first paint,
 * long before React wakes up. The same sums as `timeLeft`.
 */
const script = (to: number, madeAt: number) =>
  `{let s=Math.max(0,Math.ceil((${to}-Math.max(${madeAt},Date.now()))/1e3)),n=[s/86400,s/3600%24,s/60%60,s%60];document.currentScript.parentElement.querySelectorAll('[data-number]').forEach((e,i)=>{e.textContent=String(Math.floor(n[i])).padStart(2,'0')})}`

/** Every second, and not at all in a tab that nobody sees. */
function useSeconds(madeAt: number) {
  const [now, setNow] = useState(madeAt)
  useLayoutEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    // As in `useNow`: a clock before `madeAt` is wrong.
    const behind = Math.max(0, madeAt - Date.now())
    const tick = () => {
      clearTimeout(timer)
      if (document.hidden) return
      const time = Date.now() + behind
      setNow(time)
      timer = setTimeout(tick, 1000 - (time % 1000))
    }
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [madeAt])
  return now
}

const Tiles = ({ numbers, children }: { numbers: string[]; children?: ReactNode }) => (
  <div aria-hidden="true" data-count className="flex w-full flex-wrap justify-center gap-2">
    {units.map((unit, n) => (
      <div
        key={unit}
        className={cx(
          'max-w-26 min-w-0 grow basis-14 bg-inverse px-0.5 py-3 text-inverse tablet:basis-26 tablet:px-2',
          // Calm for people who asked for less movement: then only the minutes change.
          unit === 'seconds' && 'motion-reduce:hidden',
        )}
      >
        <p data-number suppressHydrationWarning className="type-heading-xl tabular-nums">
          {numbers[n]}
        </p>
        <p className="type-label-md max-tablet:type-label-sm">{unit}</p>
      </div>
    ))}
    {children}
  </div>
)

/**
 * The numbers are only for the eyes. A screen reader, and a page without JavaScript, has the same in
 * words: "Registration closes", and the date.
 */
function Countdown({
  to,
  words,
  madeAt,
  isPrebuilt,
}: {
  to: number
  words: string
  madeAt: number
  isPrebuilt: boolean
}) {
  const numbers = timeLeft(to - useSeconds(madeAt))
  const at = new Date(to).toISOString()
  const plain = words.replace(/ in$/, '')
  return (
    <div className="grid w-full grid-cols-1 justify-items-center gap-4">
      <p className="type-heading-md">
        {plain}
        {plain !== words && (
          <span aria-hidden="true" data-count>
            {' in'}
          </span>
        )}
      </p>
      <Tiles numbers={numbers}>{isPrebuilt && <script>{script(to, madeAt)}</script>}</Tiles>
      <noscript>
        <style>{'[data-count]{display:none!important}'}</style>
      </noscript>
      <p className="text-muted">
        <time dateTime={at}>
          {formatDay(at)}, {formatTime(at)}
        </time>
      </p>
    </div>
  )
}

/** `isPrebuilt` for public pages. The dashboard is made for each visit, and allows no script in the page. */
export function CountOrWords({
  count,
  madeAt,
  isPrebuilt = false,
}: {
  count: NonNullable<ReturnType<typeof countOf>>
  madeAt: number
  isPrebuilt?: boolean
}) {
  if ('after' in count) return <p className="type-heading-lg wrap-anywhere">{count.after}</p>
  return <Countdown key={count.to} {...count} madeAt={madeAt} isPrebuilt={isPrebuilt} />
}
