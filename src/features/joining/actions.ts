'use server'

import { addFromTick } from '@/features/contacts/add-from-tick'
import { publicAction, type AdminDb } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { must } from '@/lib/db/must'
import { isLinkCode, joiningListId } from '@/lib/links'
import { cleanCv, saveCv } from '@/lib/storage/cvs'
import { joinSchema, leaveSchema, waitSchema, type Asked, type Waiting } from './schema'

const limits = ({ email }: { email: string }, address: string) => [
  { key: `email:${email}`, max: 5, seconds: 60 * 60 },
  { key: `address:${address}`, max: 300, seconds: 60 * 60 },
]

/** Null when joining is closed. A file that no request takes is deleted in an hour. */
async function keepCv(db: AdminDb, cv: File) {
  const pdf = await cleanCv(Buffer.from(await cv.arrayBuffer()))
  const file = must(await db.rpc('join_cv_begin')) as string | null
  if (file) await saveCv(file, pdf)
  return file
}

export const askToJoin = publicAction({
  name: 'joining.ask',
  input: joinSchema,
  limits,
  run: async ({ values: { cv, ...values }, db }): Promise<Asked> => {
    const file = cv && (await keepCv(db, cv))
    if (file === null) return { result: 'closed' }
    const answer = must(
      await db.rpc('join_request', {
        p_name: values.name,
        p_email: values.email,
        p_interests: values.interests,
        p_message: values.message,
        p_semester: values.semester,
        p_phone: values.phone,
        ...(file && { p_cv: file }),
      }),
    )
    if (answer !== 'saved') return { result: 'closed' }
    const person = { ...values, newsClass: `Semester ${values.semester}` }
    await addFromTick(db, person, { source: 'form', note: 'Join the club' })
    return { result: 'saved' }
  },
})

export const waitForJoining = publicAction({
  name: 'joining.wait',
  input: waitSchema,
  limits,
  run: async ({ values, db }): Promise<Waiting> => {
    const answer = must(
      await db.rpc('join_wait', {
        p_email: values.email,
        p_public_id: joiningListId(values.email),
      }),
    )
    return { result: answer === 'saved' ? 'saved' : 'open' }
  },
})

export const leaveJoiningList = publicAction({
  name: 'joining.leave',
  input: leaveSchema,
  // Nobody can guess the code, so the loose limit of `publicAction` is enough.
  limits: () => [],
  run: async ({ values: { id, version, code }, db }) => {
    if (!isLinkCode('leave-joining-list', { id, version }, code)) {
      throw new ActionProblem('refused', 'This link does not work. Open it from our email again.')
    }
    must(await db.rpc('join_wait_leave', { p_public_id: id }))
    return { result: 'left' as const }
  },
})
