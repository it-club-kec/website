import { z } from 'zod'
import type { EmailContent } from '@/lib/email/letter'
import { sendEmail } from '@/lib/email/send'
import {
  changeAddress,
  confirmAddress,
  confirmItsYou,
  invite,
  resetPassword,
  securityNotice,
} from '@/lib/email/templates'
import { env } from '@/lib/env'
import { keyedHash } from '@/lib/hash'
import { accountLink, siteLink } from '@/lib/links'
import { logProblem } from '@/lib/log'
import { signedBody } from '../signed-body'

const address = z.string().trim().toLowerCase().pipe(z.email().max(254))
const token = z.string().regex(/^[\w-]{16,200}$/)
const code = z.string().regex(/^\d{6,10}$/)

const withLink = { signup: confirmAddress, recovery: resetPassword, invite }
const notices = {
  password_changed_notification: 'The password of your account was changed.',
  email_changed_notification: 'Your account now uses a different email to log in.',
  mfa_factor_enrolled_notification: 'An authenticator app was added to your account.',
  mfa_factor_unenrolled_notification: 'An authenticator app was removed from your account.',
}

type Letter = { to: string; content: EmailContent }
type Fields = Record<string, unknown> | undefined

/** Supabase sends many more fields. Its "redirect_to" is left out on purpose: we choose the page. */
function write(body: string): Letter[] {
  const { user, email_data: data } = JSON.parse(body) as { user: Fields; email_data: Fields }
  const type = String(data?.email_action_type) as
    keyof typeof withLink | keyof typeof notices | 'reauthentication' | 'email_change'
  switch (type) {
    case 'signup':
    case 'recovery':
    case 'invite': {
      const link = accountLink(type, token.parse(data?.token_hash))
      return [{ to: address.parse(user?.email), content: withLink[type]({ link }) }]
    }
    case 'reauthentication': {
      const content = confirmItsYou({ code: code.parse(data?.token) })
      return [{ to: address.parse(user?.email), content }]
    }
    case 'email_change': {
      // Supabase kept old names: "token_hash_new" belongs to the current address, "token_hash" to the new one.
      const needsBoth = Boolean(data?.token_hash_new)
      const letter = (to: unknown, linkToken: unknown, isNew: boolean) => ({
        to: address.parse(to),
        content: changeAddress({
          link: accountLink(type, token.parse(linkToken)),
          isNew,
          needsBoth,
        }),
      })
      const toNew = letter(user?.new_email, data?.token_hash, true)
      return needsBoth ? [toNew, letter(user?.email, data?.token_hash_new, false)] : [toNew]
    }
    case 'password_changed_notification':
    case 'email_changed_notification':
    case 'mfa_factor_enrolled_notification':
    case 'mfa_factor_unenrolled_notification': {
      // After a change of the email, the person who may have lost the account reads the old one.
      const to = address.parse(data?.old_email || user?.email)
      const contactLink = siteLink('/contact')
      return [{ to, content: securityNotice({ what: notices[type], contactLink }) }]
    }
    default: {
      const name = /^[a-z_]{1,60}$/.exec(type)?.[0]
      logProblem('email.account', { type: name, note: 'We do not use this kind of email.' })
      return []
    }
  }
}

// Supabase accepts only JSON, and shows its own error for every status that is not 200.
const no = (status: number) => Response.json({ error: 'no' }, { status })

/** The login service asks us to send its emails, so they count in the daily limit like all others. */
export async function POST(request: Request) {
  const secret = env.AUTH_EMAIL_HOOK_SECRET
  if (!secret) return new Response(null, { status: 404 })
  try {
    const signed = await signedBody(request, 'webhook', secret)
    if (!signed) return no(401)
    const letters = write(signed.body)
    if (!letters.length) return no(500)
    // Supabase gives every retry a new ID, but the same body.
    const once = keyedHash('account-email', signed.body)
    const outcomes = await Promise.all(
      letters.map(({ to, content }, index) =>
        sendEmail({
          key: `account/${once}/${index + 1}`,
          kind: 'account',
          to,
          content,
          group: 'account',
          lastTry: true,
          limitMs: 3_500, // Supabase waits 5 seconds for everything.
        }),
      ),
    )
    const problems = outcomes.filter(({ result }) => result !== 'done')
    for (const { result, note } of problems) logProblem('email.account', { result, note })
    // After an error Supabase forgets the token. An email that may have arrived must keep its link.
    return problems.every(({ result }) => result === 'unknown') ? Response.json({}) : no(500)
  } catch (error) {
    logProblem('email.account', { kind: error instanceof Error ? error.name : 'unknown' })
    return no(500)
  }
}
