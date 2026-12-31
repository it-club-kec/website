import 'server-only'
import { logInAgain } from '@/features/account/login-server'

/** Before anything with a signature. The new login ends at once, only the answer counts. */
export async function confirmPassword(email: string, password: string) {
  const { auth } = await logInAgain(email, password, 'password')
  await auth.signOut({ scope: 'local' })
}
