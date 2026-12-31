import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { formValues } from '@/lib/form-values'
import { daysOf, ScheduleFields } from './schedule-fields'

const line = (day: string) => ({ day, time: '10:00', title: 'Talk', details: '', isBreak: false })
const fields = (date: string, lastDay?: string) => (
  <form aria-label="Event">
    <ScheduleFields steps={[line('0'), line('2')]} days={daysOf(date, lastDay)} />
  </form>
)
const daysNow = () => {
  const values = formValues(screen.getByRole('form'))
  return [values['schedule.0.day'] ?? '0', values['schedule.1.day'] ?? '0']
}

test('a line stays on its day when the event gets shorter, and says that the day is gone', async () => {
  const { rerender } = render(fields('2027-02-10', '2027-02-12'))
  expect(daysNow()).toEqual(['0', '2'])
  // Two days, one day, and a date that is only half typed.
  for (const [date, lastDay] of [['2027-02-10', '2027-02-11'], ['2027-02-10'], ['']]) {
    rerender(fields(date!, lastDay))
    expect(daysNow()).toEqual(['0', '2'])
  }
  rerender(fields('2027-02-10', '2027-02-11'))
  screen.getByRole('option', { name: 'Day 3, after the event' })

  await userEvent.selectOptions(screen.getAllByLabelText('Day')[1]!, 'Day 2, 11 February')
  rerender(fields('2027-02-10', '2027-02-12'))
  expect(daysNow()).toEqual(['0', '1'])
})

test('a long event offers every day, and one day needs no list', () => {
  expect(daysOf('2027-02-01', '2027-03-31')).toHaveLength(59)
  render(<ScheduleFields steps={[line('0')]} days={daysOf('2027-02-10', undefined)} />)
  expect(screen.queryByLabelText('Day')).toBeNull()
})
