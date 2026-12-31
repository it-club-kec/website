import 'server-only'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import type { Route } from 'next'
import { currentAccount, needsSecondStep, type Staff } from './staff'

const comeBack = async () => `?next=${encodeURIComponent((await headers()).get('x-path') ?? '')}`

/** For pages. Sends people away until they are logged in, approved and past the second step. */
export async function enter(): Promise<Staff> {
  const account = await currentAccount()
  const next = await comeBack()
  if (!account) redirect(`/login${next}` as Route)
  const { role, status } = account
  if (status !== 'active' || !role) redirect('/login/waiting' as Route)
  if (needsSecondStep(account)) redirect(`/login/code${next}` as Route)
  return { ...account, role }
}

/** For a page that needs the second step from everybody. Who has no app sets it up now. */
export async function askForSecondStep({ secondStep }: Staff) {
  if (!secondStep) redirect(`/login/code${await comeBack()}` as Route)
}
