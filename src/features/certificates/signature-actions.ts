'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { adminOnly } from '@/lib/auth/staff'
import { addSignature, removeSignature, replaceSignature } from '@/lib/db/certificates'
import { cleanSignature, dropSignature, saveSignature } from '@/lib/storage/signatures'
import { nepalDay } from '@/lib/time'
import { confirmPassword } from './confirm-password'
import { cannotPrint, missingLetters } from './paper'
import { newPictureSchema, newSignatureSchema, removeSignatureSchema } from './schema'

const limit = { max: 10, seconds: 10 * 60 }
const gone = () => new ActionProblem('refused', 'This signature is not there any more.')

/** Saves the locked picture, then its row. Without the row the file goes away again. */
async function keep<Data>(file: File, write: (path: string) => Promise<Data>) {
  const path = await saveSignature(await cleanSignature(Buffer.from(await file.arrayBuffer())))
  try {
    return await write(path)
  } catch (error) {
    await dropSignature(path)
    throw error
  }
}

export const addSigner = staffAction({
  name: 'signatures.add',
  roles: adminOnly,
  input: newSignatureSchema,
  limit,
  run: async ({ values: { name, title, file, password }, staff }) => {
    for (const [field, text] of Object.entries({ name, title })) {
      const missing = await missingLetters(text)
      if (missing.length) {
        throw new ActionProblem('invalid', undefined, { [field]: cannotPrint(missing) })
      }
    }
    await confirmPassword(staff.email, password)
    const agreedOn = nepalDay(Date.now())
    await keep(file, (path) => addSignature(staff.userId, { name, title, path, agreedOn }))
    refresh()
  },
})

export const newPicture = staffAction({
  name: 'signatures.replace',
  roles: adminOnly,
  input: newPictureSchema,
  limit,
  run: async ({ values: { id, file, password }, staff }) => {
    await confirmPassword(staff.email, password)
    const agreedOn = nepalDay(Date.now())
    const old = await keep(file, async (path) => {
      const before = await replaceSignature(staff.userId, { id, path, agreedOn })
      if (!before) throw gone()
      return before
    })
    await dropSignature(old)
    refresh()
  },
})

export const removeSigner = staffAction({
  name: 'signatures.remove',
  roles: adminOnly,
  input: removeSignatureSchema,
  limit,
  run: async ({ values: { id }, staff }) => {
    const path = await removeSignature(staff.userId, id)
    if (path) await dropSignature(path)
    refresh()
  },
})
