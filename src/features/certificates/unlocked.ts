import 'server-only'
import { cookies } from 'next/headers'
import { env } from '@/lib/env'
import { keyedHash, sameSecret } from '@/lib/hash'

/** After the password, one admin may take the finished files of one group for this long. */
const minutes = 10
const name = 'certificate-files'

const proof = (staff: string, group: number, until: number) =>
  keyedHash('certificate-files', `${staff}\n${group}\n${until}`)

export async function unlockFiles(staff: string, group: number) {
  const until = Date.now() + minutes * 60_000
  ;(await cookies()).set(name, `${group}.${until}.${proof(staff, group, until)}`, {
    httpOnly: true,
    sameSite: 'strict',
    secure: env.NEXT_PUBLIC_SITE_URL.startsWith('https:'),
    path: '/',
    maxAge: minutes * 60,
  })
}

export async function areFilesOpen(staff: string, group: number) {
  const [of, end, code] = ((await cookies()).get(name)?.value ?? '').split('.')
  const until = Number(end)
  if (Number(of) !== group || !(until > Date.now()) || !code) return false
  return sameSecret(code, proof(staff, group, until))
}
