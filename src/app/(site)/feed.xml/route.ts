import { club } from '@/app/public-pages'
import { publishedPosts } from '@/features/posts/queries'
import { siteLink } from '@/lib/links'
import { madeAt } from '@/lib/made-at'
import { oneLine } from '@/lib/plain-text'

const signs: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const text = (words: string) => oneLine(words).replace(/[&<>"]/g, (sign) => signs[sign] ?? '')

/** RFC 4151. The link of a post can change, and a feed reader would show it as a new one. */
const fixedId = (name: string) => `tag:${new URL(siteLink('/')).hostname},2026:${name}`

/** The newest guides and articles together, as Atom (RFC 4287). */
export async function GET() {
  const [guides, articles] = await Promise.all([publishedPosts('guide'), publishedPosts('article')])
  const posts = [
    ...guides.map((post) => ({ ...post, address: siteLink(`/guides/${post.slug}`) })),
    ...articles.map((post) => ({ ...post, address: siteLink(`/blog/${post.slug}`) })),
  ]
    .sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
    .slice(0, 50)
  const changed = posts.length
    ? Math.max(...posts.map(({ changedAt }) => Date.parse(changedAt)))
    : await madeAt()

  const entries = posts.map(
    ({ id, title, summary, author, address, publishedAt, changedAt }) => `<entry>
<title>${text(title)}</title>
<id>${fixedId(`post/${id}`)}</id>
<link href="${address}"/>
<published>${new Date(publishedAt).toISOString()}</published>
<updated>${new Date(changedAt).toISOString()}</updated>
<author><name>${text(author) || club}</name></author>
<summary>${text(summary)}</summary>
</entry>`,
  )
  const feed = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">
<title>${club}</title>
<subtitle>Guides and articles from ${club} and its friends.</subtitle>
<id>${fixedId('feed')}</id>
<link rel="self" type="application/atom+xml" href="${siteLink('/feed.xml')}"/>
<link href="${siteLink('/')}"/>
<updated>${new Date(changed).toISOString()}</updated>
${entries.join('\n')}
</feed>
`
  return new Response(feed, { headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' } })
}
