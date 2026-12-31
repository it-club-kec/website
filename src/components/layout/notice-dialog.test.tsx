import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { type Notice, NoticeDialog } from './notice-dialog'

const notice = (id: number, title: string, message: string): Notice => ({
  id,
  title,
  message,
  buttonLabel: null,
  link: null,
  startsAt: '2020-01-01T00:00:00Z',
  endsAt: '2090-01-01T00:00:00Z',
})
const first = notice(1, 'Labs are open', 'Come in on Friday.')
const second = notice(2, 'New meeting room', 'We moved upstairs.')
const show = () =>
  render(
    <>
      <NoticeDialog notice={first} />
      <NoticeDialog notice={second} />
    </>,
  )
const opened = () => [...document.querySelectorAll('dialog[open]')]

beforeEach(() => {
  localStorage.clear()
  // jsdom has no top layer. There, `:modal` is every open box.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
  const find = Document.prototype.querySelector
  document.querySelector = ((selector: string) =>
    find.call(document, selector.replace(':modal', '[open]'))) as typeof document.querySelector
})

test('two notices open one after the other, each with its own words', () => {
  const { unmount } = show()
  const words = (box?: Element) =>
    ['aria-labelledby', 'aria-describedby'].map(
      (name) => document.getElementById(box?.getAttribute(name) ?? '')?.textContent,
    )
  expect(opened().map(words)).toEqual([['Labs are open', 'Come in on Friday.']])
  act(() => fireEvent.click(screen.getByRole('button', { name: 'Close notice' })))
  expect(opened()).toEqual([])
  unmount()

  show()
  expect(opened().map(words)).toEqual([['New meeting room', 'We moved upstairs.']])
})
