'use client'

import { useId, useRef, useState } from 'react'
import { Button, IconButton } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { FocusKeeper } from '@/components/dashboard/focus-keeper'
import { Field, Select } from '@/components/field'
import type { FormValues } from '@/lib/form-values'
import type { Place, StaffYear } from './team-words'

/** Each line has the names `places.0.year` and so on, so an error from the server finds its field. */
export function readPlaces(typed: FormValues): Place[] {
  const places: Place[] = []
  for (let index = 0; `places.${index}.year` in typed; index++) {
    const text = (part: keyof Place) => String(typed[`places.${index}.${part}`] ?? '')
    places.push({ year: text('year'), title: text('title'), group: text('group') })
  }
  return places
}

/** One line for each year of a person. */
export function PlacesBox({
  places,
  years,
  known,
  onFirst,
}: {
  places: Place[]
  years: StaffYear[]
  known: { titles: string[]; groups: string[] }
  /** Hears of the first line, for the preview. */
  onFirst: (place: Place | undefined) => void
}) {
  const id = useId()
  const nextKey = useRef(places.length)
  const [lines, setLines] = useState(places.map((place, key) => ({ ...place, key })))
  const change = (next: typeof lines) => {
    setLines(next)
    onFirst(next[0])
  }
  const edit = (key: number, part: Partial<Place>) =>
    change(lines.map((line) => (line.key === key ? { ...line, ...part } : line)))
  const free = years.filter((year) => !lines.some((line) => line.year === String(year.id)))
  const add = () => {
    const last = lines.at(-1)
    change([
      ...lines,
      {
        key: nextKey.current++,
        year: String(free[0]?.id ?? ''),
        title: '',
        group: last?.group ?? '',
      },
    ])
  }

  return (
    <Box title="Years in the club">
      <p className="text-muted">
        One line per year. The same person can hold a different role each year.
      </p>
      <datalist id={`${id}-titles`}>
        {known.titles.map((title) => (
          <option key={title} value={title} />
        ))}
      </datalist>
      <datalist id={`${id}-groups`}>
        {known.groups.map((group) => (
          <option key={group} value={group} />
        ))}
      </datalist>
      <FocusKeeper label="Years in the club" className="grid grid-cols-1 gap-6 empty:hidden">
        {lines.map((line, index) => {
          const year = years.find(({ id }) => String(id) === line.year)
          const field = (part: keyof Place) => ({
            name: `places.${index}.${part}`,
            value: line[part],
            required: true,
            onChange: (event: { target: { value: string } }) =>
              edit(line.key, { [part]: event.target.value }),
          })
          return (
            <div
              key={line.key}
              role="group"
              aria-label={year ? `Year ${year.name}` : 'A year'}
              className="grid grid-cols-1 gap-4 border-b border-default pb-6 last:border-0 last:pb-0 tablet:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_minmax(0,3fr)_auto] tablet:border-0 tablet:pb-0"
            >
              <Select
                label="Year"
                {...field('year')}
                options={years
                  .filter((one) => one === year || free.includes(one))
                  .map(({ id, name, isLive }) => ({
                    value: String(id),
                    label: isLive ? name : `${name}, draft`,
                  }))}
              />
              <Field
                label="Role"
                maxLength={80}
                list={`${id}-titles`}
                autoComplete="off"
                {...field('title')}
              />
              <Field
                label="Group"
                maxLength={60}
                list={`${id}-groups`}
                autoComplete="off"
                {...field('group')}
              />
              <IconButton
                variant="ghost"
                icon="delete"
                label={`Remove ${year?.name ?? 'this line'}`}
                onClick={() => change(lines.filter(({ key }) => key !== line.key))}
                className="justify-self-end tablet:mt-7"
              />
            </div>
          )
        })}
      </FocusKeeper>
      {lines.length === 0 && (
        <p className="text-muted">Without a year this person is on no page of the site.</p>
      )}
      <Button
        variant="secondary"
        onClick={add}
        disabled={free.length === 0}
        className="justify-self-start"
      >
        Add a year
      </Button>
    </Box>
  )
}
