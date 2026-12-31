'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Select } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { addYear } from './staff-actions'
import type { StaffYear } from './team-words'
import { westernYear, yearChoices, yearName } from './year-name'

/** `years` come newest first. */
export function AddYear({ years }: { years: StaffYear[] }) {
  const say = useToast()
  const { push } = useRouter()
  const [open, setOpen] = useState(false)
  const newest = years[0]
  const choices = yearChoices(years.map(({ slug }) => slug))
  const [chosen, setChosen] = useState('')
  const year = choices.includes(chosen) ? chosen : choices[0]!
  const close = () => setOpen(false)
  return (
    <>
      <Button variant="secondary" size="md" icon="add" onClick={() => setOpen(true)}>
        Add a year
      </Button>
      <Dialog open={open} onClose={close} title="Add a year">
        <Form
          key={newest?.slug}
          action={addYear}
          onDone={({ slug }) => {
            close()
            say({ message: `The year ${yearName(slug)} is ready as a draft` })
            push(`/dashboard/team?year=${slug}` as Route)
          }}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Not yet
              </Button>
              <SubmitButton>Add as a draft</SubmitButton>
            </>
          }
        >
          <Select
            label="Year"
            name="year"
            value={year}
            onChange={(event) => setChosen(event.target.value)}
            hint={
              newest &&
              'The next one, or a year that is missing. Older teams find their place by themselves.'
            }
            options={choices.map((slug) => ({
              value: slug,
              label: `${yearName(slug)} (${westernYear(slug)})${newest && slug > newest.slug ? ', the next one' : ''}`,
            }))}
            required
          />
          {newest && (
            <Select
              key={year}
              label="Start with"
              name="from"
              placeholder="Nobody"
              defaultValue={year > newest.slug ? String(newest.id) : ''}
              hint="You can change every role before visitors see it."
              options={years.map(({ id, name }) => ({
                value: String(id),
                label: `The team of ${name}`,
              }))}
            />
          )}
        </Form>
      </Dialog>
    </>
  )
}
