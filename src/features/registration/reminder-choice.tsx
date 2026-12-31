import { Checkbox } from '@/components/choice'
import { reminders, type Reminder } from './reminders'

/** Every person gets only the reminders they tick here. */
export function ReminderChoice({ left, chosen }: { left: Reminder[]; chosen: Reminder[] }) {
  if (!left.length) return null
  return (
    <fieldset>
      <legend className="mb-1 type-label-md">Remind me by email</legend>
      {left.map((reminder) => (
        <Checkbox
          key={reminder}
          name="reminders"
          value={reminder}
          label={reminders[reminder]}
          defaultChecked={chosen.includes(reminder)}
        />
      ))}
    </fieldset>
  )
}
