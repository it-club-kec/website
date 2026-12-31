import { act, render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { Field } from '@/components/field'
import { Form } from '@/components/form'
import type { ActionResult } from './action-result'
import { useEditing, type Saved } from './use-editing'

Element.prototype.scrollIntoView = () => Promise.resolve()

type Values = { title: string; place: string }
type Send = (mine: Values, version: number) => Promise<ActionResult<Saved<Values>>>

const loaded = { title: 'Git', place: 'Lab' }

function Editor({ send }: { send: Send }) {
  const { round, values, both, form, save } = useEditing<Values>({
    loaded,
    version: 1,
    read: ({ title, place }) => ({ title: String(title), place: String(place) }),
  })
  return (
    <Form key={round} action={(typed) => save(typed as never, send)} submit="Save">
      <div ref={form}>
        {both && <p>Both changed: {both.join() || 'nothing'}</p>}
        <Field label="Title" name="title" defaultValue={values.title} />
        <Field label="Place" name="place" defaultValue={values.place} />
      </div>
    </Form>
  )
}

/** A database that holds one row, and somebody else who can save in between. */
function database() {
  const row = { version: 1, current: { ...loaded } }
  const send = vi.fn<Send>(async (mine, version) => {
    const saved = version === row.version
    if (saved) Object.assign(row, { version: version + 1, current: mine })
    return { ok: true, data: { saved, ...row } }
  })
  const theySave = (change: Partial<Values>) =>
    Object.assign(row, { version: row.version + 1, current: { ...row.current, ...change } })
  return { row, send, theySave }
}

const box = (name: string) => screen.getByRole<HTMLInputElement>('textbox', { name })
const type = async (name: string, words: string) => {
  await userEvent.clear(box(name))
  await userEvent.type(box(name), words)
}
const press = () => userEvent.click(screen.getByRole('button', { name: 'Save' }))

test('two people change two parts: nothing is saved until the second one looked at both', async () => {
  const { row, send, theySave } = database()
  render(<Editor send={send} />)
  await type('Title', 'Git for all')
  theySave({ place: 'Hall' })
  await press()
  await screen.findByText('Both changed: nothing')
  expect([box('Title').value, box('Place').value]).toEqual(['Git for all', 'Hall'])
  expect(row.current).toEqual({ title: 'Git', place: 'Hall' })
  await press()
  expect(row.current).toEqual({ title: 'Git for all', place: 'Hall' })
  expect(screen.queryByText(/Both changed/)).toBeNull()
})

test('my words stay through a second surprise, and saving twice needs no reload', async () => {
  const { row, send, theySave } = database()
  render(<Editor send={send} />)
  await type('Title', 'Mine')
  theySave({ title: 'Theirs' })
  await press()
  await screen.findByText('Both changed: title')
  theySave({ place: 'Hall' })
  await press()
  await screen.findByText(/Both changed/)
  expect([box('Title').value, box('Place').value]).toEqual(['Mine', 'Hall'])
  await press()
  expect(row.current).toEqual({ title: 'Mine', place: 'Hall' })
  await type('Title', 'Mine again')
  await press()
  expect(row.current.title).toBe('Mine again')
})

test('a new version without a change in this form is saved without a question', async () => {
  const { row, send, theySave } = database()
  render(<Editor send={send} />)
  await type('Title', 'Git 2')
  theySave({})
  await press()
  expect(row.current.title).toBe('Git 2')
  expect(screen.queryByText(/Both changed/)).toBeNull()
})

test('when only the answer got lost, saving again asks nothing', async () => {
  const { row, send } = database()
  render(<Editor send={send} />)
  await type('Title', 'Git 2')
  const real = send.getMockImplementation()!
  send.mockImplementationOnce(async (...sent) => {
    await real(...sent)
    throw new TypeError('Failed to fetch')
  })
  await press()
  await screen.findByText(/We could not reach the site/)
  await press()
  expect(row).toEqual({ version: 3, current: { title: 'Git 2', place: 'Lab' } })
  expect(screen.queryByText(/Both changed/)).toBeNull()
})

test('a quiet save waits its turn, knows its own lost words, and never touches the form', async () => {
  const { row, send, theySave } = database()
  const { result } = renderHook(() =>
    useEditing<Values>({ loaded, version: 1, read: (typed) => typed as Values }),
  )
  const save = (title: string, quiet = true) =>
    act(() => result.current.save({ ...loaded, title }, send, quiet))

  // Two at once: the second one knows the version that the first one made.
  await act(async () => {
    const both = [1, 2].map((n) => result.current.save({ ...loaded, title: `v${n}` }, send, true))
    expect((await Promise.all(both)).map((one) => one.ok && one.data.saved)).toEqual([true, true])
  })
  expect(row).toMatchObject({ version: 3, current: { title: 'v2' } })

  // It arrives, only the answer is lost. More is typed before the next try.
  send.mockImplementationOnce(async (mine) => {
    theySave({ title: mine.title.trim() })
    throw new TypeError('Failed to fetch')
  })
  await expect(save('in the ')).rejects.toThrow()
  expect(await save('in the middle')).toMatchObject({ data: { saved: true } })

  theySave({ title: 'Theirs' })
  expect(await save('Mine')).toMatchObject({ data: { saved: false } })
  expect(result.current).toMatchObject({ round: 0, both: null })
  expect(row.current.title).toBe('Theirs')
  await save('Mine', false)
  expect(result.current).toMatchObject({ round: 1, both: ['title'], values: { title: 'Mine' } })
})

test('words that waited on the device are joined with what is there now', () => {
  const { result } = renderHook(() =>
    useEditing<Values>({
      loaded: { title: 'Git', place: 'Hall' },
      version: 2,
      read: (typed) => typed as Values,
    }),
  )
  const now = () => result.current.values
  act(() => result.current.bring({ title: 'Git for all', place: 'Lab' }, loaded, now()))
  expect(result.current).toMatchObject({
    round: 1,
    both: null,
    values: { title: 'Git for all', place: 'Hall' },
  })
  act(() => result.current.bring({ title: 'Git', place: 'Roof' }, loaded, now()))
  expect(result.current).toMatchObject({ both: ['place'], values: { place: 'Roof' } })
})

test('words typed since then are handed back when older words take their place', () => {
  const { result } = renderHook(() =>
    useEditing<Values>({ loaded, version: 1, read: (typed) => typed as Values }),
  )
  const typed = { ...loaded, title: 'Typed now', place: 'Roof' }
  let other: unknown
  act(() => {
    other = result.current.bring({ ...loaded, title: 'Older' }, loaded, typed)
  })
  expect(result.current).toMatchObject({ both: null, values: { title: 'Older', place: 'Roof' } })
  expect(other).toEqual({ words: typed, base: loaded })
})
