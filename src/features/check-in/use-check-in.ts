import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { Problem } from '@/lib/action-result'
import { formatTime } from '@/lib/time'
import { withScans, type Guest, type Scan } from './guest'
import { atOnce } from './schema'
import { sendScans } from './send-scans'
import {
  forgetLists,
  forgetScans,
  keepPage,
  keepScan,
  savedList,
  saveList,
  waitingScans,
} from './store'

const newsEvery = 30_000
/** Whoever lost the role or the login sees no names from then on. Taking a role away also logs that person out. */
const noAccess = new Set<Problem>(['login', 'not_allowed', 'second_step'])
/** The names were erased here, or the code was never on the list. */
const noName = (at: string) => `A check-in at ${formatTime(at)}`

type Refusal = { problem: Problem; message: string }

/** The list at the door. Every press is written on the phone first and sent afterwards. */
export function useCheckIn({ event, endsAt }: { event: number; endsAt: string }) {
  const [list, setList] = useState<Guest[] | null>(null)
  const [waiting, setWaiting] = useState<Scan[]>([])
  const [isOffline, setOffline] = useState(false)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const [lost, setLost] = useState<string[]>([])
  const [canKeep, setCanKeep] = useState(true)
  const [isOver, setIsOver] = useState(false)
  // React shows these a moment later, but the next scan and the next answer need them at once.
  const now = useRef({ list: [] as Guest[], waiting: [] as Scan[] })
  const sending = useRef<Promise<boolean> | null>(null)

  const show = useCallback((change: Partial<(typeof now)['current']>) => {
    Object.assign(now.current, change)
    if (change.list) setList(change.list)
    if (change.waiting) setWaiting(change.waiting)
  }, [])

  /** What waits on this phone stays. It holds no names. */
  const hideNames = useCallback(async (everything: boolean) => {
    now.current.list = []
    setList(null)
    await forgetLists({ everything }).catch(() => {})
  }, [])

  /** Answers whether the list is the newest one now. */
  const exchange = useCallback(async () => {
    do {
      const scans = now.current.waiting.slice(0, atOnce)
      const answer = await sendScans(event, scans)
      const isOver = Date.parse(endsAt) <= Date.now()
      setIsOver(isOver)
      setOffline(!answer)
      if (!answer) {
        if (isOver) await hideNames(false)
        return false
      }
      setRefusal(answer.ok ? null : answer)
      if (!answer.ok) {
        if (noAccess.has(answer.problem)) await hideNames(true)
        return false
      }
      const { guests, lost } = answer.data
      const isUndone = (lost: string) =>
        now.current.waiting.some(({ id, undo }) => undo && id === lost)
      if (lost.length > 0) {
        const names = scans
          .filter(({ id }) => lost.includes(id) && !isUndone(id))
          .map(
            ({ key, at }) =>
              now.current.list.find((guest) => guest.key === key)?.name ?? noName(at),
          )
        setLost((before) => [...new Set([...before, ...names])])
      }
      show({
        list: guests,
        waiting: now.current.waiting.filter((scan) => !scans.includes(scan)),
      })
      await Promise.all([
        scans.length > 0 && forgetScans(scans),
        isOver ? forgetLists() : saveList({ event, endsAt, guests }),
      ]).catch(() => setCanKeep(false))
    } while (now.current.waiting.length > 0)
    return true
  }, [event, endsAt, show, hideNames])

  /** Sends what waits and asks for the newest list. A second call waits for the first. */
  const sync = useCallback(
    () => (sending.current ??= exchange().finally(() => (sending.current = null))),
    [exchange],
  )

  const start = useEffectEvent(async () => {
    try {
      const [saved, scans] = await Promise.all([savedList(event), waitingScans(event)])
      const kept = new Set(scans.map(({ id, undo }) => `${id} ${undo}`))
      const onlyHere = now.current.waiting.filter(({ id, undo }) => !kept.has(`${id} ${undo}`))
      show({ ...(saved && { list: saved.guests }), waiting: [...scans, ...onlyHere] })
    } catch {
      setCanKeep(false)
    }
    await sync()
    // Only a help: without it the page still works while it stays open.
    if (Date.parse(endsAt) > Date.now()) await keepPage(event).catch(() => {})
  })

  useEffect(() => {
    void start()
    const look = () => {
      if (document.visibilityState === 'visible') void sync()
    }
    const clock = setInterval(look, newsEvery)
    addEventListener('online', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(clock)
      removeEventListener('online', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [sync])

  const guests = useMemo(() => list && withScans(list, waiting), [list, waiting])
  const find = useCallback(
    (key: string) =>
      withScans(now.current.list, now.current.waiting).find((guest) => guest.key === key),
    [],
  )

  const add = useCallback(
    async (scan: Scan) => {
      await keepScan(event, scan).catch(() => setCanKeep(false))
      show({ waiting: [...now.current.waiting, scan] })
      // An exchange that runs already sees this scan at its end and goes round once more.
      void sync()
    },
    [event, show, sync],
  )

  return {
    guests,
    find,
    sync,
    /** Answers with the ID of the scan. A code that waits here already keeps the one it has. */
    checkIn: useCallback(
      async (key: string) => {
        const last = now.current.waiting.findLast((scan) => scan.key === key)
        if (last && !last.undo) return last.id
        const id = crypto.randomUUID()
        await add({ id, key, at: new Date().toISOString(), undo: false })
        return id
      },
      [add],
    ),
    undo: useCallback(
      ({ key, scan }: Pick<Guest, 'key' | 'scan'>) =>
        scan ? add({ id: scan, key, at: new Date().toISOString(), undo: true }) : undefined,
      [add],
    ),
    waiting: waiting.length,
    isWaiting: (id: string) => waiting.some((scan) => scan.id === id),
    isOffline,
    refusal,
    lost,
    clearLost: useCallback(() => setLost([]), []),
    canKeep,
    isOver,
  }
}
