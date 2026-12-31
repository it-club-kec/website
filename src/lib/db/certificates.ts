import 'server-only'
import { adminDb } from './admin'
import { must, mustOnceMore } from './must'

/**
 * The steps that only our server may take, each after an action looked at who asks. The database
 * looks again: `staff` has to be an active person with the right.
 */

/** A test of this version went out. False when somebody changed the group meanwhile. */
export async function testWentOut(staff: string, group: number, version: number) {
  const wanted = { p_actor: staff, p_batch: group, p_version: version }
  return must(await adminDb.rpc('certificates_tested', wanted))
}

/** Starts the one run that may use the signatures. The caller asked for the password just before. */
export const approveGroup = (
  staff: string,
  wanted: { group: number; hash: string; signatures: number[]; send: boolean },
) =>
  adminDb.rpc('certificate_approve', {
    p_actor: staff,
    p_batch: wanted.group,
    p_hash: wanted.hash,
    p_signature_ids: wanted.signatures,
    p_send: wanted.send,
  })

/** A finished file and the link that opens it. `version` belongs to the link. */
export type Finished = {
  id: string
  version: number
  name: string
  email: string | null
  path: string
}

/** Both write down who took the files. */
export const finishedOfGroup = async (staff: string, group: number) =>
  must(await adminDb.rpc('certificates_download', { p_actor: staff, p_batch: group })) as Finished[]
export const finishedOne = async (staff: string, group: number, id: number) => {
  const wanted = { p_actor: staff, p_batch: group, p_id: id }
  return must(await adminDb.rpc('certificate_download', wanted)) as Finished | null
}

export const addSignature = async (
  staff: string,
  signer: { name: string; title: string; path: string; agreedOn: string },
) =>
  must(
    await adminDb.rpc('signature_add', {
      p_actor: staff,
      p_name: signer.name,
      p_title: signer.title,
      p_file_path: signer.path,
      p_agreed_on: signer.agreedOn,
    }),
  )

/** Both answer with the file that nobody needs any more, or null when the signature is gone. */
export const replaceSignature = async (
  staff: string,
  { id, path, agreedOn }: { id: number; path: string; agreedOn: string },
) =>
  must(
    await adminDb.rpc('signature_replace', {
      p_actor: staff,
      p_id: id,
      p_file_path: path,
      p_agreed_on: agreedOn,
    }),
  ) as string | null
export const removeSignature = async (staff: string, id: number) =>
  (await mustOnceMore(() => adminDb.rpc('signature_remove', { p_actor: staff, p_id: id }))) as
    string | null
