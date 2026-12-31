import type { MetadataRoute } from 'next'
import { siteUrl } from '@/lib/public-env'

/**
 * Pages that must not be found say `noindex` themselves. A line here would only tell everybody where
 * they are, and stop search engines from reading that `noindex`. AI may read the public pages too.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: '*', disallow: '/api/' },
    sitemap: `${siteUrl}/sitemap.xml`,
  }
}
