import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ToastProvider } from '@/components/toast'
import { PageTour } from './page-tour'
import type { Step } from './step'
import { TourProvider } from './tour'

let path = '/dashboard'
vi.mock('next/navigation', () => ({ usePathname: () => path }))

const steps: Step[] = [
  { at: 'one', title: 'First thing', text: 'About one.' },
  { at: 'not-here', title: 'Never shown', text: 'Nothing.' },
  { at: 'two', title: 'Second thing', text: [{ name: 'Two', text: 'About two.' }] },
]

function Page() {
  return (
    <ToastProvider>
      <TourProvider around={steps}>
        <main id="content" tabIndex={-1}>
          <PageTour steps={steps} />
          <p data-tour="one">One</p>
          <p data-tour="two">Two</p>
        </main>
      </TourProvider>
    </ToastProvider>
  )
}

/** The answer is kept in the module too, so each visit loads its own. */
async function offerPage(person = 'one') {
  vi.resetModules()
  const { TourOffer } = await import('./tour-offer')
  const { TourProvider } = await import('./tour')
  const { ToastProvider } = await import('@/components/toast')
  return (
    <ToastProvider>
      <TourProvider around={steps}>
        <main id="content" tabIndex={-1}>
          <TourOffer person={person} />
          <p data-tour="one">One</p>
        </main>
      </TourProvider>
    </ToastProvider>
  )
}

beforeEach(() => {
  path = '/dashboard'
  localStorage.clear()
  // jsdom draws nothing and has no modal dialogs.
  Element.prototype.scrollIntoView = () => Promise.resolve()
  vi.stubGlobal('scrollBy', () => {})
  Element.prototype.getBoundingClientRect = () => new DOMRect(10, 10, 100, 40)
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true
    this.querySelector('button')?.focus()
  }
  HTMLDialogElement.prototype.close = function () {
    this.open = false
  }
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const button = (name: string) => screen.getByRole('button', { name })

it('goes through what is on the page, counts only that, and gives the focus back', async () => {
  const user = userEvent.setup()
  render(<Page />)
  await user.click(button('How this page works'))
  const box = await screen.findByRole('dialog', { name: 'First thing' })
  expect(box).toHaveProperty('open', true)
  expect(screen.getByText('1 of 2')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Back' })).toBeNull()
  expect(document.activeElement).toBe(button('Next'))

  await user.keyboard('{Enter}')
  await screen.findByRole('dialog', { name: 'Second thing' })
  expect(screen.getByText('2 of 2')).toBeTruthy()
  expect(document.activeElement).toBe(button('Done'))

  await user.keyboard('{ArrowLeft}')
  await screen.findByRole('dialog', { name: 'First thing' })
  expect(box.contains(document.activeElement)).toBe(true)
  await user.keyboard('{ArrowRight}')
  await user.click(await screen.findByRole('button', { name: 'Done' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(document.activeElement).toBe(button('How this page works'))
})

it('goes on when what it explains disappears, and ends when nothing is left', async () => {
  const user = userEvent.setup()
  render(<Page />)
  await user.click(button('How this page works'))
  await screen.findByRole('dialog', { name: 'First thing' })
  document.querySelector('[data-tour=one]')!.removeAttribute('data-tour')
  act(() => void dispatchEvent(new Event('resize')))
  await screen.findByRole('dialog', { name: 'Second thing' })
  document.querySelector('[data-tour=two]')!.removeAttribute('data-tour')
  act(() => void dispatchEvent(new Event('resize')))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('goes on by one step, however often the screen changes', async () => {
  const user = userEvent.setup()
  const three = [steps[0]!, steps[2]!, { at: 'three', title: 'Third thing', text: 'About three.' }]
  render(
    <ToastProvider>
      <TourProvider around={three}>
        <PageTour steps={three} />
        {['one', 'two', 'three'].map((name) => (
          <p key={name} data-tour={name} />
        ))}
      </TourProvider>
    </ToastProvider>,
  )
  await user.click(button('How this page works'))
  await screen.findByRole('dialog', { name: 'First thing' })
  document.querySelector('[data-tour=one]')!.removeAttribute('data-tour')
  act(() => {
    for (const name of ['resize', 'scroll', 'resize']) dispatchEvent(new Event(name))
  })
  await screen.findByRole('dialog', { name: 'Second thing' })
})

it('ends when the page changes', async () => {
  const user = userEvent.setup()
  const { rerender } = render(<Page />)
  await user.click(button('How this page works'))
  await screen.findByRole('dialog')
  path = '/dashboard/events'
  rerender(<Page />)
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
})

it('has no button on a page with nothing to explain', () => {
  Element.prototype.getBoundingClientRect = () => new DOMRect()
  render(<Page />)
  expect(screen.queryByRole('button', { name: 'How this page works' })).toBeNull()
})

it('offers the first tour once, and never starts by itself', async () => {
  const user = userEvent.setup()
  const { unmount } = render(await offerPage())
  expect(screen.queryByRole('dialog')).toBeNull()
  await user.click(button('Not now'))
  expect(screen.queryByText('New here?')).toBeNull()
  expect(document.activeElement?.id).toBe('content')
  unmount()
  render(await offerPage())
  expect(screen.queryByText('New here?')).toBeNull()
})

it('offers the tour to the next person on the same computer', async () => {
  const user = userEvent.setup()
  const { unmount } = render(await offerPage())
  await user.click(button('Not now'))
  unmount()
  render(await offerPage('two'))
  expect(screen.getByText('New here?')).toBeTruthy()
})

it('starts from the offer, which is answered then too', async () => {
  const user = userEvent.setup()
  render(await offerPage())
  await user.click(button('Show me around'))
  await screen.findByRole('dialog', { name: 'First thing' })
  expect(localStorage.getItem('tour-offer/one')).toBe('1')
  await user.click(button('Close the tour'))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(document.activeElement?.id).toBe('content')
})

it('works when the browser keeps nothing', async () => {
  const blocked = () => {
    throw new DOMException('Blocked', 'SecurityError')
  }
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked)
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked)
  const user = userEvent.setup()
  const page = await offerPage()
  const { unmount } = render(page)
  await user.click(button('Not now'))
  expect(screen.queryByText('New here?')).toBeNull()
  unmount()
  render(page)
  expect(screen.queryByText('New here?')).toBeNull()
})
