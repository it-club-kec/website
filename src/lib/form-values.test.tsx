import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { expect, test } from 'vitest'
import { findMistakes, formValues } from './form-values'

function form(children: ReactNode) {
  const { container } = render(<form>{children}</form>)
  return container.querySelector('form') as HTMLFormElement
}

test('an empty number, date or time is left out, and empty text is not', () => {
  const values = formValues(
    form(
      <>
        <input name="seats" type="number" />
        <input name="day" type="date" />
        <input name="starts" type="time" />
        <input name="both" type="datetime-local" />
        <input name="price" type="number" defaultValue="0" />
        <input name="note" />
      </>,
    ),
  )
  expect(values).toEqual({ price: '0', note: '' })
})

test('a field nobody can change cannot stop the form', () => {
  const found = findMistakes(
    form(
      <>
        <input name="locked" type="email" defaultValue="old" readOnly />
        <fieldset disabled>
          <input name="off" required />
          <fieldset data-needs-one="topics" />
        </fieldset>
      </>,
    ),
  )
  expect(found).toEqual({})
})

test('a wrong step is explained in simple words', async () => {
  const element = form(
    <>
      <input name="seats" type="number" />
      <input name="weight" type="number" step="0.5" />
    </>,
  )
  await userEvent.type(element.querySelector('[name=seats]') as Element, '1.5')
  await userEvent.type(element.querySelector('[name=weight]') as Element, '1.2')
  expect(findMistakes(element)).toEqual({
    seats: 'Write a whole number.',
    weight: 'Use steps of 0.5.',
  })
})
