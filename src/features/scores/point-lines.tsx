'use client'

import { useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { TextLink } from '@/components/link'
import { useToast } from '@/components/toast'
import { amount, formatMoment } from '@/lib/time'
import { arenaPage } from './addresses'
import { Question, useFocusAfter } from './dialog-parts'
import type { PointLine } from './lines'
import { undoPoints } from './points-actions'

export const signed = (points: number) => (points > 0 ? `+${points}` : `−${Math.abs(points)}`)

/** `withTeam` on the page of an event, where every line can be of another team. */
export function PointLines({
  lines,
  event,
  withTeam = false,
}: {
  lines: PointLine[]
  event: number
  withTeam?: boolean
}) {
  const [asked, setAsked] = useState<{ line: PointLine; requestId: string } | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const close = () => setIsOpen(false)
  const list = useRef<HTMLUListElement>(null)
  const askedLine = useRef<HTMLLIElement>(null)
  useFocusAfter(isOpen, () => askedLine.current ?? list.current)
  if (lines.length === 0) {
    return <p className="type-body-md text-muted">No points yet.</p>
  }
  return (
    <>
      <ul ref={list} tabIndex={-1}>
        {lines.map((line) => {
          const { id, points, reason, team, at, by, kind, isUndone } = line
          return (
            <li
              key={id}
              ref={id === asked?.line.id ? askedLine : undefined}
              tabIndex={-1}
              className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-default py-3 last:border-b-0 last:pb-0"
            >
              <span className="min-w-14 type-heading-sm tabular-nums">
                {signed(points)}
                <span className="sr-only"> points</span>
              </span>
              <div className="min-w-0 flex-1 basis-32 wrap-anywhere">
                <p className="type-label-lg">
                  {withTeam && (
                    <>
                      <TextLink look="inline" href={arenaPage(event, 'teams', team.id)}>
                        {team.name}
                      </TextLink>
                      :{' '}
                    </>
                  )}
                  {reason}
                </p>
                <p className="type-body-sm text-muted">
                  {formatMoment(at)}, by {by}
                </p>
              </div>
              {isUndone ? (
                <Badge>Undone</Badge>
              ) : (
                (kind === 'hand' || kind === 'solve') && (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Undo ${signed(points)} for ${team.name}, ${reason}`}
                    onClick={() => {
                      setAsked({ line, requestId: crypto.randomUUID() })
                      setIsOpen(true)
                    }}
                  >
                    Undo
                  </Button>
                )
              )}
            </li>
          )
        })}
      </ul>
      <Dialog open={isOpen} onClose={close} title="Undo these points?">
        {asked && (
          <Question
            action={() => undoPoints({ entry: asked.line.id, requestId: asked.requestId })}
            onDone={() => say({ message: 'Undone' })}
            onClose={close}
            button="Undo the points"
          >
            <p className="text-muted">
              {asked.line.team.name} {asked.line.points > 0 ? 'loses' : 'gets back'}{' '}
              {amount(Math.abs(asked.line.points), 'point')}: {asked.line.reason}. Both lines stay
              in the list. An undo cannot be undone, but you can give the points again.
            </p>
            {asked.line.kind === 'solve' && (
              <Alert tone="warning" title="The team cannot send this flag again">
                The challenge counts as not solved, but the website still knows the flag of this
                team.
              </Alert>
            )}
          </Question>
        )}
      </Dialog>
    </>
  )
}
