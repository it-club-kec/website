'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { adminOnly } from '@/lib/auth/staff'
import { canPrint } from '@/lib/certificates/print'
import { approveGroup } from '@/lib/db/certificates'
import { must } from '@/lib/db/must'
import { clubMailbox } from '@/lib/email/mailbox'
import { confirmPassword } from './confirm-password'
import { inWords } from './database-words'
import { groupById, peopleOfGroup } from './queries'
import {
  approveSchema,
  groupIdSchema,
  groupSchema,
  oneCertificateSchema,
  sendAgainSchema,
  unlockSchema,
} from './schema'
import { unlockFiles } from './unlocked'

const fewTries = { max: 10, seconds: 10 * 60 }

/** The one moment that lets the signatures out: this admin, this group, this content, 10 minutes. */
export const approve = staffAction({
  name: 'certificates.approve',
  roles: adminOnly,
  input: approveSchema,
  limit: fewTries,
  run: async ({ values: { group: id, hash, send, password }, staff }) => {
    if (!canPrint()) {
      throw new ActionProblem(
        'refused',
        'This website has no public address yet, and the address stands on every certificate. Do this on the real website.',
      )
    }
    const group = await groupById(id)
    if (!group) throw new ActionProblem('refused', 'This group is not there any more.')
    if ((await peopleOfGroup(id)).some(({ missing }) => missing.length)) {
      throw new ActionProblem('refused', 'A name has letters we cannot print. Correct it first.')
    }
    await confirmPassword(staff.email, password)
    await inWords(() =>
      approveGroup(staff.userId, { group: id, hash, signatures: group.signatures, send }),
    )
  },
})

/** After the password, this admin can take the finished files of this group for 10 minutes. */
export const openFiles = staffAction({
  name: 'certificates.open_files',
  roles: adminOnly,
  input: unlockSchema,
  limit: fewTries,
  run: async ({ values: { group, password }, staff }) => {
    await confirmPassword(staff.email, password)
    await unlockFiles(staff.userId, group)
    refresh()
  },
})

export const sendAll = staffAction({
  name: 'certificates.send',
  right: 'certificates',
  input: groupSchema,
  run: async ({ values: { group }, db }) => {
    const amount = await inWords(() => db.rpc('certificates_send', { p_batch: group }))
    refresh()
    return { amount }
  },
})

export const stopAll = staffAction({
  name: 'certificates.stop',
  right: 'certificates',
  input: groupSchema,
  run: async ({ values: { group }, db }) => {
    const amount = await inWords(() => db.rpc('certificates_stop', { p_batch: group }))
    refresh()
    return { amount }
  },
})

export const sendAgain = staffAction({
  name: 'certificates.send_again',
  right: 'certificates',
  input: sendAgainSchema,
  run: async ({ values: { id, version, email }, db }) => {
    await inWords(
      () => db.rpc('certificate_send_again', { p_id: id, p_version: version, p_email: email }),
      { email: 'This person has a certificate with this address already.' },
    )
    refresh()
  },
})

export const markSent = staffAction({
  name: 'certificates.by_hand',
  roles: adminOnly,
  input: oneCertificateSchema,
  run: async ({ values: { id, version }, db }) => {
    await inWords(() => db.rpc('certificate_by_hand', { p_id: id, p_version: version }))
    refresh()
  },
})

export const cancelCertificate = staffAction({
  name: 'certificates.cancel',
  right: 'certificates',
  input: oneCertificateSchema.pick({ id: true }),
  run: async ({ values: { id }, db }) => {
    must(await db.rpc('certificate_cancel', { p_id: id }))
    refresh()
  },
})

/** For the certificates that wait for the next day. Each still goes to one person, never as a group. */
export const sendRestFromMailbox = staffAction({
  name: 'certificates.gmail_rest',
  roles: adminOnly,
  input: groupIdSchema,
  run: async ({ values: { id }, db }) => {
    if (!clubMailbox()) throw new ActionProblem('refused', 'No mailbox is set up.')
    const emails = await inWords(() =>
      db.rpc('gmail_send_rest', { p_about: 'certificates', p_id: id }),
    )
    refresh()
    return { emails }
  },
})
