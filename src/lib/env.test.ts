import { describe, expect, it } from 'vitest'

process.env = { ...process.env, ...validSettings() }
const { readEnv } = await import('./env')

function validSettings() {
  const secret = 'x'.repeat(44)
  return {
    NODE_ENV: 'test' as const,
    NEXT_PUBLIC_SITE_URL: 'http://localhost:3000',
    SUPABASE_URL: 'http://127.0.0.1:55321',
    SUPABASE_PUBLISHABLE_KEY: 'publishable-key-for-tests',
    SUPABASE_SECRET_KEY: 'secret-key-only-for-tests',
    JOBS_SECRET: secret,
    HASH_PEPPER: secret,
    LINK_SECRET: secret,
    SIGNATURE_ENCRYPTION_KEY: secret,
    EMAIL_FROM: 'KEC IT Club <hello@example.com>',
  }
}

describe('settings', () => {
  it('accepts a complete set and fills in the email default', () => {
    expect(readEnv(validSettings()).EMAIL_PROVIDER).toBe('log')
  })

  it('names what is missing', () => {
    expect(() => readEnv({ ...validSettings(), LINK_SECRET: undefined })).toThrow(/LINK_SECRET/)
  })

  it('never repeats a value in the message', () => {
    const run = () => readEnv({ ...validSettings(), JOBS_SECRET: 'short-but-private' })
    expect(run).toThrow(/JOBS_SECRET/)
    expect(run).not.toThrow(/short-but-private/)
  })

  it('takes the address of Cloudinary or none, and never repeats a wrong one', () => {
    const run = (CLOUDINARY_URL?: string) => readEnv({ ...validSettings(), CLOUDINARY_URL })
    expect(run().CLOUDINARY_URL).toBeUndefined()
    expect(run('').CLOUDINARY_URL).toBeUndefined()
    expect(run('cloudinary://123:secret@my-cloud').CLOUDINARY_URL).toBeTruthy()
    const wrong = () => run('cloudinary://123:short-but-private')
    expect(wrong).toThrow(/CLOUDINARY_URL must look like/)
    expect(wrong).not.toThrow(/short-but-private/)
  })

  it('needs a Resend key before it may send real emails', () => {
    expect(() => readEnv({ ...validSettings(), EMAIL_PROVIDER: 'resend' })).toThrow(
      /RESEND_API_KEY/,
    )
  })

  it('takes Outlook only complete, and not together with Gmail', () => {
    const outlook = {
      OUTLOOK_USER: 'club@example.com',
      OUTLOOK_TENANT_ID: 'college.example.com',
      OUTLOOK_CLIENT_ID: '00000000-0000-0000-0000-000000000001',
      OUTLOOK_CLIENT_SECRET: 'made up',
    }
    const run = (more: object) => () => readEnv({ ...validSettings(), ...more })
    expect(run(outlook)).not.toThrow()
    expect(run({ OUTLOOK_USER: '', OUTLOOK_CLIENT_SECRET: '' })).not.toThrow()
    expect(run({ ...outlook, OUTLOOK_CLIENT_SECRET: '' })).toThrow(
      /OUTLOOK_CLIENT_SECRET is needed/,
    )
    expect(run({ ...outlook, OUTLOOK_TENANT_ID: '../evil' })).toThrow(/OUTLOOK_TENANT_ID/)
    expect(run({ ...outlook, GMAIL_USER: 'club@example.com' })).toThrow(/GMAIL_USER must be empty/)
  })

  it('refuses the live site without a bot check or real email', () => {
    const live = () => readEnv({ ...validSettings(), VERCEL_ENV: 'production' })
    expect(live).toThrow(/TURNSTILE_SECRET_KEY/)
    expect(live).toThrow(/EMAIL_PROVIDER/)
  })
})
