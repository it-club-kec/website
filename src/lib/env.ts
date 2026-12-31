import 'server-only'
import { z } from 'zod'
import { readCloudinaryUrl } from './storage/cloudinary-url'

const secret = z
  .string()
  .min(32, 'must be at least 32 characters. Make one with: openssl rand -base64 32')
const optional = z
  .string()
  .optional()
  .transform((value) => value || undefined)

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    VERCEL_ENV: z.enum(['development', 'preview', 'production']).optional(),
    NEXT_PUBLIC_SITE_URL: z.url(),
    SUPABASE_URL: z.url(),
    SUPABASE_PUBLISHABLE_KEY: z.string().min(20),
    SUPABASE_SECRET_KEY: z.string().min(20),
    JOBS_SECRET: secret,
    HASH_PEPPER: secret,
    LINK_SECRET: secret,
    SIGNATURE_ENCRYPTION_KEY: secret,
    EMAIL_PROVIDER: z.enum(['log', 'resend']).default('log'),
    EMAIL_FROM: z.string().min(3),
    /** The mailbox that gets the answers. `replyTo` adds a tag to it. */
    EMAIL_REPLY_TO: optional.pipe(
      z
        .email()
        .refine((address) => !address.includes('+'), 'must have no +. The site adds its own tag')
        .optional(),
    ),
    /** Where the `log` provider shows its emails, also in a finished build. */
    MAILPIT_URL: optional.pipe(z.url().optional()),
    RESEND_API_KEY: optional,
    RESEND_WEBHOOK_SECRET: optional,
    GMAIL_USER: optional.pipe(z.email().optional()),
    // Google shows it as four groups of four letters.
    GMAIL_APP_PASSWORD: optional.transform((value) => value?.replace(/\s/g, '')),
    OUTLOOK_USER: optional.pipe(z.email().optional()),
    OUTLOOK_TENANT_ID: optional.pipe(
      z
        .string()
        .regex(/^[a-z0-9.-]+$/i, 'must be the ID or the domain of the organization')
        .optional(),
    ),
    OUTLOOK_CLIENT_ID: optional.pipe(z.guid().optional()),
    OUTLOOK_CLIENT_SECRET: optional,
    AUTH_EMAIL_HOOK_SECRET: optional,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: optional,
    TURNSTILE_SECRET_KEY: optional,
    DISCORD_WEBHOOK_URL: optional,
    /** Gallery photos go to Cloudinary with it, and to Supabase without it. */
    CLOUDINARY_URL: optional.refine(
      (value) => !value || readCloudinaryUrl(value),
      'must look like cloudinary://key:secret@cloud-name',
    ),
    /** Reads the commits of hackathon teams. Works without, but then only one repository a minute. */
    GITHUB_TOKEN: optional,
    GITHUB_WEBHOOK_SECRET: optional.pipe(secret.optional()),
  })
  .superRefine((env, context) => {
    const need = (name: keyof typeof env, why: string) => {
      if (!env[name]) context.addIssue({ code: 'custom', path: [name], message: why })
    }
    if (env.EMAIL_PROVIDER === 'resend') {
      need('RESEND_API_KEY', 'is needed when EMAIL_PROVIDER is resend')
      need('RESEND_WEBHOOK_SECRET', 'is needed when EMAIL_PROVIDER is resend')
    }
    const outlook = [
      'OUTLOOK_USER',
      'OUTLOOK_TENANT_ID',
      'OUTLOOK_CLIENT_ID',
      'OUTLOOK_CLIENT_SECRET',
    ] as const
    if (outlook.some((name) => env[name])) {
      for (const name of outlook) need(name, 'is needed for Outlook, or leave all four empty')
      if (env.GMAIL_USER) {
        context.addIssue({
          code: 'custom',
          path: ['GMAIL_USER'],
          message: 'must be empty when Outlook is set. Use one of them',
        })
      }
    }
    if (env.VERCEL_ENV === 'production') {
      need('NEXT_PUBLIC_TURNSTILE_SITE_KEY', 'is needed on the live site')
      need('TURNSTILE_SECRET_KEY', 'is needed on the live site')
      need('AUTH_EMAIL_HOOK_SECRET', 'is needed on the live site')
      if (env.EMAIL_PROVIDER === 'log') {
        context.addIssue({
          code: 'custom',
          path: ['EMAIL_PROVIDER'],
          message: 'must send real emails on the live site',
        })
      }
    }
  })

export type Env = z.output<typeof envSchema>

/** Names and reasons only. A value must never reach a log. */
export function readEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source)
  if (result.success) return result.data
  const problems = result.error.issues.map((issue) => `  ${issue.path.join('.')} ${issue.message}`)
  throw new Error(
    `These settings are missing or wrong. See .env.example.\n${[...new Set(problems)].join('\n')}`,
  )
}

export const env = readEnv(process.env)
