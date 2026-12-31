/**
 * NUL and half of an emoji look like nothing on the page, and Postgres refuses them. U+FFFE and U+FFFF
 * are no letters at all, and a feed or a sitemap with one of them cannot be read.
 */
export const storable = (text: string) => text.replace(/[\0\uFFFE\uFFFF]|\p{Cs}/gu, '')
