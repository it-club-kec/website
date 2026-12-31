'use client'

import { useRef, useState } from 'react'
import { Button, IconButton } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Field, Select } from '@/components/field'
import { formatShortDay, nepalDay } from '@/lib/time'
import type { Step } from './schema'

/** `schema.ts` allows two months. */
const mostDays = 61

/** The days of an event, for a list to choose from. Without a date there are none yet. */
export function daysOf(date: string, lastDay = date) {
  if (!date) return []
  const first = Date.parse(date)
  const count = Math.round((Date.parse(lastDay) - first) / 86_400_000) + 1
  return Array.from({ length: Math.min(Math.max(count || 1, 1), mostDays) }, (_, index) => ({
    value: String(index),
    label: `Day ${index + 1}, ${formatShortDay(nepalDay(first + index * 86_400_000))}`,
  }))
}

type Line = { key: string; step: Step }
const empty: Step = { day: '0', time: '', title: '', details: '', isBreak: false }

/**
 * A line keeps its day when the event gets shorter, and saving says what is wrong with it.
 * One day needs no list.
 */
function DayOf({
  name,
  saved,
  days,
}: {
  name: string
  saved: string
  days: ReturnType<typeof daysOf>
}) {
  const [day, setDay] = useState(saved)
  const isGone = !days.some(({ value }) => value === day)
  if (saved === '0' && day === '0' && days.length < 2) return null
  const gone = `Day ${Number(day) + 1}${days.length > 0 ? ', after the event' : ''}`
  return (
    <Select
      label="Day"
      name={name}
      options={isGone ? [...days, { value: day, label: gone }] : days}
      value={day}
      onChange={(event) => setDay(event.target.value)}
      required
      className="flex-1 basis-40"
    />
  )
}

/** What happens when. The fields are named `schedule.0.title`, so each mistake stands on its own line. */
export function ScheduleFields({
  steps,
  days,
}: {
  steps: Step[]
  days: ReturnType<typeof daysOf>
}) {
  const [lines, setLines] = useState<Line[]>(() =>
    steps.map((step, index) => ({ key: `saved-${index}`, step })),
  )
  const made = useRef(0)
  const list = useRef<HTMLUListElement>(null)
  const add = useRef<HTMLButtonElement>(null)

  function addLine() {
    const key = `new-${made.current++}`
    // On an event of several days, the next line is most likely on the same day as the last one.
    const last = list.current?.querySelector<HTMLSelectElement>('li:last-child select')?.value
    setLines((now) => [...now, { key, step: { ...empty, day: last ?? '0' } }])
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLElement>('li:last-child :is(select, input)')?.focus(),
    )
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      {lines.length > 0 && (
        <ul ref={list} className="grid grid-cols-1 gap-4">
          {lines.map(({ key, step }, index) => (
            <li key={key} className="grid grid-cols-1 gap-4 border border-default p-4">
              <div className="flex flex-wrap items-start gap-4">
                <DayOf name={`schedule.${index}.day`} saved={step.day} days={days} />
                <Field
                  label="Starts"
                  name={`schedule.${index}.time`}
                  type="time"
                  defaultValue={step.time}
                  required
                  className="flex-1 basis-28"
                />
                <Field
                  label="What happens"
                  name={`schedule.${index}.title`}
                  defaultValue={step.title}
                  maxLength={120}
                  required
                  className="flex-4 basis-48"
                />
              </div>
              <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
                <Field
                  label="More about it (optional)"
                  name={`schedule.${index}.details`}
                  defaultValue={step.details}
                  maxLength={300}
                  className="flex-1 basis-48"
                />
                <Checkbox
                  label="A break"
                  name={`schedule.${index}.isBreak`}
                  defaultChecked={step.isBreak}
                />
                <IconButton
                  variant="ghost"
                  size="md"
                  icon="delete"
                  label={`Remove line ${index + 1}`}
                  onClick={() => {
                    setLines((now) => now.filter((line) => line.key !== key))
                    add.current?.focus()
                  }}
                  className="mb-1 ml-auto"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Button
        ref={add}
        variant="secondary"
        size="md"
        icon="add"
        onClick={addLine}
        className="justify-self-start"
      >
        Add a line
      </Button>
    </div>
  )
}
