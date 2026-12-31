import { photoFolder, readCloudinaryUrl } from './storage/cloudinary-url'

export const staffPaths = ['dashboard', 'login', 'sign-up', 'forgot-password', 'reset-password']

const isDevelopment = process.env.NODE_ENV === 'development'
const photos = readCloudinaryUrl(process.env.CLOUDINARY_URL)
const pictures = [process.env.SUPABASE_URL, photos && photoFolder(photos.cloud)]
const turnstile = 'https://challenges.cloudflare.com'

/**
 * Prebuilt pages cannot carry a nonce, so public pages allow Next's own inline scripts.
 * Staff pages are made per request and get a nonce from src/proxy.ts.
 */
export function contentSecurityPolicy(nonce?: string) {
  const scripts = nonce ? `'nonce-${nonce}' 'strict-dynamic'` : `'unsafe-inline' ${turnstile}`
  return [
    `default-src 'self'`,
    `script-src 'self' ${scripts}${isDevelopment ? " 'unsafe-eval'" : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    ['img-src', `'self'`, 'data:', 'blob:', ...pictures].filter(Boolean).join(' '),
    `font-src 'self'`,
    `connect-src 'self'${isDevelopment ? ' ws:' : ''}`,
    `frame-src ${turnstile}`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ].join('; ')
}

const permissions = (camera: string) => ({
  key: 'Permissions-Policy',
  value: `camera=(${camera}), microphone=(), geolocation=(), payment=(), usb=()`,
})

/** The camera scans QR codes here. A browser reads this only when it loads a page from the server. */
export const checkInHeaders = {
  source: '/dashboard/events/:id/check-in',
  headers: [permissions('self')],
}

/**
 * Previews and local builds must never be in a search engine. On Vercel only the live site counts as
 * production. The addresses stay open in robots.txt, or nobody would read this.
 */
export const hiddenUnlessLive = (vercelEnv = process.env.VERCEL_ENV) =>
  vercelEnv === 'production' ? [] : [{ key: 'X-Robots-Tag', value: 'noindex' }]

export const securityHeaders = [
  ...hiddenUnlessLive(),
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  permissions(''),
]
