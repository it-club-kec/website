import { act, fireEvent, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { Form } from '@/components/form'
import { NewsTick } from './news-tick'

const send = vi.fn<(typed: object) => Promise<{ ok: true; data: null }>>(async () => ({
  ok: true,
  data: null,
}))
const box = () => screen.getByLabelText<HTMLInputElement>(/^Tell me about future events/)
const press = () =>
  act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Send' })))
const show = (askClass?: boolean) =>
  render(
    <Form action={send} submit="Send">
      <NewsTick askClass={askClass} />
    </Form>,
  )

test('it is not ticked from the start, and without the tick nothing more is asked or sent', async () => {
  show()
  expect(box().checked).toBe(false)
  expect(screen.queryByLabelText('Phone')).toBeNull()
  await press()
  expect(send.mock.lastCall?.[0]).toEqual({ news: false })
})

test('after the tick come the fields, and they go again with it', async () => {
  show()
  fireEvent.click(box())
  fireEvent.change(await screen.findByLabelText('Phone'), { target: { value: '9800000000' } })
  fireEvent.click(screen.getByLabelText('CTF'))
  await press()
  expect(send.mock.lastCall?.[0]).toEqual({
    news: true,
    newsPhone: '9800000000',
    newsCollege: '',
    newsClass: '',
    newsInterests: ['ctf'],
  })
  fireEvent.click(box())
  expect(screen.queryByLabelText('Phone')).toBeNull()
  await press()
  expect(send.mock.lastCall?.[0]).toEqual({ news: false })
})

test('a form that knows the semester does not ask for it twice', async () => {
  show(false)
  fireEvent.click(box())
  await screen.findByLabelText('Phone')
  expect(screen.queryByLabelText('Semester or grade')).toBeNull()
})
