import { render as draw, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactElement } from 'react'
import { beforeEach, expect, test, vi } from 'vitest'
import { Form } from '@/components/form'
import { ToastProvider } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'
import { findPictures, uploadPicture } from './actions'
import { CoverField, PictureField } from './picture-field'

vi.mock('./actions', () => ({ findPictures: vi.fn(), uploadPicture: vi.fn() }))

// jsdom has no dialogs, cannot scroll and opens no pictures.
Element.prototype.scrollIntoView = () => Promise.resolve()
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
}
URL.createObjectURL = () => 'blob:made-up'
URL.revokeObjectURL = () => {}

const render = (form: ReactElement) => draw(form, { wrapper: ToastProvider })

const picture = (id: number, alt: string) => ({
  id,
  src: `/${id}.webp`,
  small: `/${id}-small.webp`,
  width: 800,
  height: 600,
  alt,
})
const lab = picture(7, 'A lab')
const save = vi.fn<(input: Record<string, string>) => Promise<ActionResult<null>>>()
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
/** jsdom does not see a file that a test chose, so its own check of `required` has to go. */
async function chooseFile(content: string) {
  const file = new File([content], 'robot.png', { type: 'image/png' })
  const input = screen.getByLabelText<HTMLInputElement>(/Drop a picture/)
  input.required = false
  await userEvent.upload(input, file)
  return file
}
async function sent() {
  save.mockClear()
  await press('Save')
  return save.mock.lastCall?.[0]
}

beforeEach(() => {
  save.mockResolvedValue({ ok: true, data: null })
  vi.mocked(findPictures).mockResolvedValue({ ok: true, data: { pictures: [lab], more: false } })
  vi.mocked(uploadPicture).mockReset()
  vi.stubGlobal('createImageBitmap', async () => ({ width: 100, height: 50 }))
})

test('a picture from Media is sent by its ID, and removing it sends nothing', async () => {
  render(
    <Form action={save} submit="Save">
      <PictureField label="Photo" name="photo" required />
    </Form>,
  )
  expect(await sent()).toBeUndefined()
  const choose = screen.getByRole('button', { name: 'Add a picture' })
  expect(choose.getAttribute('aria-invalid')).toBe('true')
  expect(document.activeElement).toBe(choose)

  await userEvent.click(choose)
  await userEvent.click(screen.getByRole('tab', { name: 'Media' }))
  await userEvent.click(await screen.findByRole('button', { name: 'A lab' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  expect(screen.queryByText('Fill this in.')).toBeNull()
  expect(await sent()).toEqual({ photo: '7' })

  await press('Remove')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add a picture' }))
  expect(await sent()).toBeUndefined()
})

test('an upload needs a description, and the new picture is chosen at once', async () => {
  vi.mocked(uploadPicture).mockResolvedValue({ ok: true, data: picture(8, 'A robot') })
  render(
    <Form action={save} submit="Save">
      <PictureField label="Photo" name="photo" picture={lab} />
    </Form>,
  )
  await press('Change')
  const dialog = within(screen.getByRole('dialog'))
  const file = await chooseFile('made up')
  await userEvent.click(dialog.getByRole('button', { name: 'Upload' }))
  expect(uploadPicture).not.toHaveBeenCalled()
  await userEvent.type(dialog.getByRole('textbox', { name: /What does it show/ }), 'A robot')
  await userEvent.click(dialog.getByRole('button', { name: 'Upload' }))
  expect(uploadPicture).toHaveBeenCalledWith({ file, alt: 'A robot' })
  expect(save).not.toHaveBeenCalled()
  expect(await sent()).toEqual({ photo: '8' })
  expect(screen.queryByText(/You uploaded this before/)).toBeNull()

  vi.mocked(uploadPicture).mockResolvedValue({ ok: true, data: { ...lab, wasThere: true } })
  await press('Change')
  await chooseFile('made up')
  await userEvent.type(dialog.getByRole('textbox', { name: /What does it show/ }), 'Other words')
  await userEvent.click(dialog.getByRole('button', { name: 'Upload' }))
  expect(await screen.findByText('You uploaded this before. It says: “A lab”.')).toBeTruthy()
})

test('a file the browser cannot open is never sent', async () => {
  vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('broken')))
  render(
    <Form action={save} submit="Save">
      <PictureField label="Photo" name="photo" />
    </Form>,
  )
  await press('Add a picture')
  const dialog = within(screen.getByRole('dialog'))
  await chooseFile('<html>')
  await userEvent.type(dialog.getByRole('textbox', { name: /What does it show/ }), 'A robot')
  await userEvent.click(dialog.getByRole('button', { name: 'Upload' }))
  expect(await dialog.findByText(/We cannot open this picture/)).toBeTruthy()
  expect(uploadPicture).not.toHaveBeenCalled()
})

test('a cover is a drawing or a picture, never both', async () => {
  const onPicture = vi.fn()
  render(
    <Form action={save} submit="Save">
      <CoverField
        coverKey="ctf-color"
        picture={lab}
        suggest={['general-color', 'ctf-color']}
        onPicture={onPicture}
      />
    </Form>,
  )
  expect(screen.getByRole('img', { name: 'A lab' })).toBeTruthy()
  expect(await sent()).toEqual({ coverKey: 'ctf-color', coverId: '7' })
  await press('General, color')
  expect(onPicture).toHaveBeenCalledExactlyOnceWith(null)
  expect(await sent()).toEqual({ coverKey: 'general-color', coverId: '' })
  await press('More covers')
  await userEvent.type(screen.getByRole('searchbox', { name: /drawings/ }), 'robot')
  await press('Robotics, black')
  expect(await sent()).toEqual({ coverKey: 'robotics-black', coverId: '' })
})
