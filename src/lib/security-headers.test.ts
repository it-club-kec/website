import { describe, expect, it, vi } from 'vitest'
import { config } from '../proxy'
import {
  checkInHeaders,
  contentSecurityPolicy,
  hiddenUnlessLive,
  securityHeaders,
  staffPaths,
} from './security-headers'

describe('content security policy', () => {
  it('uses a nonce and no unsafe scripts on staff pages', () => {
    const scripts = contentSecurityPolicy('abc').match(/script-src [^;]+/)?.[0]
    expect(scripts).toContain("'nonce-abc'")
    expect(scripts).not.toContain('unsafe-inline')
  })

  it('loads photos from our own folder at Cloudinary, and only when we use it', async () => {
    const pictures = (policy: string) => policy.match(/img-src [^;]+/)?.[0] ?? ''
    expect(pictures(contentSecurityPolicy())).not.toContain('cloudinary')
    vi.stubEnv('CLOUDINARY_URL', 'cloudinary://123:very-secret@my-cloud')
    vi.resetModules()
    const policy = (await import('./security-headers')).contentSecurityPolicy()
    vi.unstubAllEnvs()
    expect(pictures(policy)).toMatch(/ https:\/\/res\.cloudinary\.com\/my-cloud\/image\/upload\/$/)
    expect(policy).not.toMatch(/very-secret|123/)
  })

  it('never allows the page inside a frame', () => {
    expect(contentSecurityPolicy()).toContain("frame-ancestors 'none'")
  })

  it('covers the same staff paths in the proxy as in the headers', () => {
    expect(config.matcher).toEqual([`/(${staffPaths.join('|')})/:path*`])
  })

  it('allows the camera only on the check-in page of an event', () => {
    const camera = (headers: { key: string; value: string }[]) =>
      headers.find(({ key }) => key === 'Permissions-Policy')?.value.match(/camera=\(.*?\)/)?.[0]
    expect(camera(securityHeaders)).toBe('camera=()')
    expect(camera(checkInHeaders.headers)).toBe('camera=(self)')
    expect(checkInHeaders.source).toBe('/dashboard/events/:id/check-in')
  })
})

it('hides every build from search engines except the live one', () => {
  const hidden = [{ key: 'X-Robots-Tag', value: 'noindex' }]
  for (const place of ['', 'preview', 'development'])
    expect(hiddenUnlessLive(place)).toEqual(hidden)
  expect(hiddenUnlessLive('production')).toEqual([])
  // The tests run on a computer, so this is a local build.
  expect(securityHeaders).toEqual(expect.arrayContaining(hidden))
})
