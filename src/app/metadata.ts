import type { Metadata, Viewport } from 'next'
import { themeColors } from '@/components/theme/theme-script'
import { drawnCover, type Picture } from '@/lib/picture'
import { googleCode, siteUrl } from '@/lib/public-env'
import { about, club } from './public-pages'

const homeTitle = `${club}: the IT club of Kathmandu Engineering College`

/** Social networks show no SVG, so a drawn cover is shared as its PNG from scripts/share-pictures.mjs. */
export function sharePicture({ src, width, height, alt }: Picture) {
  const drawing = /^\/art\/covers\/(.+)\.svg$/.exec(src)
  return drawing
    ? { url: `/art/share/${drawing[1]}.png`, width: 1200, height: 630 }
    : { url: src, width, height, alt }
}

/** What search engines and shared links show. Without a title it is the home page. */
export function pageMetadata({
  title,
  inSearch,
  description,
  path,
  picture = drawnCover(null),
  markdown,
  post,
}: {
  title?: string
  /** A longer title for search results. It must make sense without the page. */
  inSearch?: string
  description?: string
  path: string
  picture?: Picture
  /** The address of the same words as Markdown. */
  markdown?: string
  /** Only for a guide or an article. */
  post?: { publishedAt: string; changedAt: string }
}) {
  return {
    ...(title && {
      title: inSearch?.includes(club) ? { absolute: inSearch } : (inSearch ?? title),
    }),
    description: description || about,
    alternates: {
      canonical: path,
      types: {
        'application/atom+xml': '/feed.xml',
        ...(markdown && { 'text/markdown': markdown }),
      },
    },
    openGraph: {
      ...(post
        ? { type: 'article', publishedTime: post.publishedAt, modifiedTime: post.changedAt }
        : { type: 'website' }),
      locale: 'en_US',
      siteName: club,
      title: title ?? club,
      description: description || about,
      url: path,
      images: sharePicture(picture),
    },
    twitter: { card: 'summary_large_image' },
  } satisfies Metadata
}

export const baseMetadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: homeTitle, template: `%s | ${club}` },
  description: about,
  applicationName: club,
  // Google may show a large picture and as many words as it wants. A page with its own `robots` is not touched.
  robots: {
    googleBot: { 'max-image-preview': 'large', 'max-snippet': -1, 'max-video-preview': -1 },
  },
  verification: { google: googleCode },
}

export const baseViewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: themeColors.light },
    { media: '(prefers-color-scheme: dark)', color: themeColors.dark },
  ],
}
