'use client'

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@/components/button'
import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'
import type { Ranked } from './ranked'
import { count } from './words'

const row =
  'flex min-h-18 items-center gap-3 border-b px-3 py-3 tablet:gap-6 tablet:px-6 forced-colors:border-[CanvasText]'

/**
 * One team. `isMine` marks the team of this device. The first place is volt in both themes.
 * `moved` is how many places it went up, or down when it is below zero.
 */
export function RankRow({
  team: { name, points, place, detail, stat, unit },
  isMine = false,
  moved = 0,
  as: Row = 'li',
  children,
}: {
  team: Ranked
  isMine?: boolean
  moved?: number
  as?: 'li' | 'div'
  children?: ReactNode
}) {
  const leads = place === 1 && points > 0
  const quiet = leads ? 'text-on-brand' : 'text-muted'
  return (
    <Row
      className={cx(
        row,
        leads
          ? 'border-transparent bg-brand text-on-brand'
          : isMine
            ? 'border-strong bg-subtle'
            : 'border-default bg-canvas',
      )}
    >
      <span className="w-8 shrink-0 type-heading-lg tabular-nums tablet:w-12">
        <span className="sr-only">Place </span>
        {place}
      </span>
      <span className="flex w-14 shrink-0 items-center gap-1 type-label-md tabular-nums max-tablet:hidden">
        {moved !== 0 && (
          <>
            <Icon name={moved > 0 ? 'arrow-upward' : 'arrow-downward'} className="size-4" />
            <span className="sr-only">{moved > 0 ? 'up' : 'down'} </span>
            {Math.abs(moved)}
          </>
        )}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block type-label-lg wrap-anywhere">
          {name}
          {isMine && <span className="font-normal"> (you)</span>}
        </span>
        <span className={cx('block type-body-sm', quiet)}>{children ?? detail}</span>
      </span>
      {stat && <span className={cx('w-40 shrink-0 max-tablet:hidden', quiet)}>{stat}</span>}
      <span className="shrink-0 text-right type-heading-md tabular-nums tablet:w-24">
        {points}
        <span className="sr-only">
          {' '}
          {unit ?? 'point'}
          {points !== 1 && 's'}
        </span>
      </span>
    </Row>
  )
}

/** The places that changed with the last new order. They stay until the order changes again. */
function useMoves(teams: Ranked[]) {
  const order = teams.map(({ id, place }) => `${id}:${place}`).join()
  const [last, setLast] = useState({
    order,
    places: placesOf(teams),
    moves: new Map<number, number>(),
  })
  if (last.order === order) return last.moves
  const places = placesOf(teams)
  const moves = new Map(
    [...places].map(([id, place]) => [id, (last.places.get(id) ?? place) - place] as const),
  )
  setLast({ order, places, moves })
  return moves
}
const placesOf = (teams: Ranked[]) => new Map(teams.map(({ id, place }) => [id, place]))

const slide = { duration: 500, easing: 'cubic-bezier(0.65, 0, 0.35, 1)' }

/** Teams that change places slide to their new row. With less motion they simply stand there. */
export function RankList({
  teams,
  mine,
  short,
  label,
}: {
  teams: Ranked[]
  mine?: number
  /** This many rows first, the others after a press. */
  short?: number
  label: string
}) {
  const [all, setAll] = useState(false)
  const rows = useRef<HTMLOListElement>(null)
  const tops = useRef(new Map<string, number>())
  const moves = useMoves(teams)
  const isLong = short !== undefined && teams.length > short
  const shown = isLong && !all ? teams.slice(0, short) : teams

  useLayoutEffect(() => {
    const before = tops.current
    tops.current = new Map()
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    for (const [index, element] of [...(rows.current?.children ?? [])].entries()) {
      const id = String(shown[index]?.id)
      const top = (element as HTMLElement).offsetTop
      tops.current.set(id, top)
      const way = (before.get(id) ?? top) - top
      if (way !== 0 && !calm)
        element.animate([{ transform: `translateY(${way}px)` }, { transform: 'none' }], slide)
    }
  })

  return (
    <div className="grid grid-cols-1 justify-items-start gap-4">
      <ol ref={rows} aria-label={label} className="relative w-full">
        {shown.map((team) => (
          <RankRow key={team.id} team={team} isMine={team.id === mine} moved={moves.get(team.id)} />
        ))}
      </ol>
      {isLong && (
        <Button variant="secondary" size="md" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? `Show only the first ${short}` : `Show all ${count(teams.length, 'team')}`}
        </Button>
      )}
    </div>
  )
}
