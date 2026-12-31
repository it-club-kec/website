import 'server-only'
import { adminDb } from '../db/admin'

const bucket = () => adminDb.storage.from('certificates')

export async function saveCertificate(path: string, pdf: Buffer) {
  const { error } = await bucket().upload(path, pdf, {
    contentType: 'application/pdf',
    cacheControl: '0',
  })
  if (error) throw error
}

export async function readCertificate(path: string) {
  const { data, error } = await bucket().download(path)
  if (error) throw error
  return Buffer.from(await data.arrayBuffer())
}

export const dropCertificate = async (path: string) => void (await bucket().remove([path]))
