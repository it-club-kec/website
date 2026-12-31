import { createHash } from 'node:crypto'
import { globSync, readFileSync } from 'node:fs'
import type { NextConfig } from 'next'
import {
  checkInHeaders,
  contentSecurityPolicy,
  securityHeaders,
  staffPaths,
} from './src/lib/security-headers'

/** Changes when one of these files does. */
function versionOf(files: string) {
  const hash = createHash('sha256')
  for (const file of globSync(files).sort()) hash.update(readFileSync(file))
  return hash.digest('hex').slice(0, 8)
}

const nextConfig: NextConfig = {
  env: {
    ICONS_VERSION: versionOf('public/icons.svg'),
    YAKS_VERSION: versionOf('public/art/yak/*.svg'),
  },
  cacheComponents: true,
  partialPrefetching: true,
  typedRoutes: true,
  agentRules: false,
  poweredByHeader: false,
  images: { unoptimized: true },
  // It finds its own file next to itself, which a bundle would move.
  serverExternalPackages: ['harfbuzzjs'],
  outputFileTracingIncludes: {
    '/api/jobs/run': ['./src/lib/certificates/fonts/*.ttf'],
    '/dashboard/certificates/**': ['./src/lib/certificates/fonts/*.ttf'],
  },
  experimental: {
    globalNotFound: true,
    agentUpgrade: false,
    // A CV of 2 MB and the words around it.
    serverActions: { bodySizeLimit: '2.5mb' },
  },
  turbopack: {
    rules: { '*.css': { loaders: ['@tailwindcss/turbopack'], as: '*.css' } },
  },
  redirects: async () => [
    {
      source: '/dashboard/leaderboards/:path*',
      destination: '/dashboard/dristi/:path*',
      permanent: true,
    },
  ],
  headers: async () => [
    { source: '/(.*)', headers: securityHeaders },
    checkInHeaders,
    {
      source: '/:drawing(icons.svg|art/.*)',
      headers: [
        { key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' },
      ],
    },
    {
      source: `/((?!(?:${staffPaths.join('|')})(?:/|$)).*)`,
      headers: [{ key: 'Content-Security-Policy', value: contentSecurityPolicy() }],
    },
  ],
}

export default nextConfig
