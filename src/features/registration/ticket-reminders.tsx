'use client'

import { useState } from 'react'
import { Form } from '@/components/form'
import { withLink } from '@/lib/private-link'
import { chooseReminders } from './actions'
import { ReminderChoice } from './reminder-choice'
import type { Reminder } from './reminders'
import type { Place } from './schema'

const save = withLink(chooseReminders)

export function TicketReminders({ left, chosen }: Place['reminders']) {
  const [isSaved, setIsSaved] = useState(false)
  if (!left.length) return null
  return (
    <div className="w-80 max-w-full border-t border-default pt-6 text-start">
      <Form
        action={(values: { reminders: Reminder[] }) => {
          setIsSaved(false)
          return save(values)
        }}
        onDone={() => setIsSaved(true)}
        submit="Save"
      >
        <ReminderChoice left={left} chosen={chosen} />
      </Form>
      {isSaved && (
        <p role="status" className="mt-3 text-muted">
          Saved. You get exactly these.
        </p>
      )}
    </div>
  )
}
