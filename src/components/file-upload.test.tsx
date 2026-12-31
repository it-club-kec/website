import { act } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { expect, test, vi } from 'vitest'
import { FileUpload } from './file-upload'

test('a file chosen before our code has loaded is not forgotten', async () => {
  const onFile = vi.fn()
  const upload = <FileUpload label="Photo" name="photo" accept="image/png" onFile={onFile} />
  const box = document.createElement('div')
  document.body.append(box)
  box.innerHTML = renderToString(upload)
  const file = new File(['x'], 'robot.png', { type: 'image/png' })
  Object.defineProperty(box.querySelector('input'), 'files', { value: [file] })

  const root = await act(() => hydrateRoot(box, upload))
  expect(onFile).toHaveBeenCalledExactlyOnceWith(file)
  expect(box.textContent).toContain('robot.png')
  await act(() => root.unmount())
  box.remove()
})
