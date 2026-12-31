import { randomBytes } from 'node:crypto'

const secret = () => randomBytes(32).toString('base64')

/** For tests and GitHub, which have no access to any real project. */
export const madeUpEnv = {
  NEXT_PUBLIC_SITE_URL: 'http://localhost:3100',
  SUPABASE_URL: 'http://127.0.0.1:55321',
  SUPABASE_PUBLISHABLE_KEY: secret(),
  SUPABASE_SECRET_KEY: secret(),
  JOBS_SECRET: secret(),
  HASH_PEPPER: secret(),
  LINK_SECRET: secret(),
  SIGNATURE_ENCRYPTION_KEY: secret(),
  EMAIL_PROVIDER: 'log',
  EMAIL_FROM: 'KEC IT Club <hello@example.com>',
}
