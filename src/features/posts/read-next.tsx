import { BlogCard, GuideCard } from '@/components/cards/post-cards'
import { SectionHeading } from '@/components/layout/section-heading'
import { readNext, type Section } from './lists'
import type { PostSummary } from './post'

const sections = {
  guides: { Card: GuideCard, link: { label: 'All guides', href: '/guides' } },
  blog: { Card: BlogCard, link: { label: 'All articles', href: '/blog' } },
} as const

/** Three cards on a wide screen, two on a small one. */
export function ReadNext({
  section,
  posts,
  current,
}: {
  section: Section
  posts: PostSummary[]
  current: PostSummary
}) {
  const next = readNext(posts, current)
  if (next.length === 0) return null
  const { Card, link } = sections[section]
  return (
    <section className="bg-subtle">
      <div className="page-width grid grid-cols-1 gap-8 section-space tablet:gap-10">
        <SectionHeading title="Read next" link={link} />
        <ul className="grid gap-4 tablet:grid-cols-2 tablet:gap-6 desktop:grid-cols-3">
          {next.map((post) => (
            <li key={post.slug} className="grid max-desktop:nth-3:hidden">
              <Card post={post} />
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
