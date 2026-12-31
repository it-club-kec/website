import { EmptySection } from '@/components/cards/empty-section'
import { GuideCard } from '@/components/cards/post-cards'
import { PageTop } from '@/components/layout/page-top'
import { Pagination } from '@/components/pagination'
import { SearchForm } from '@/features/search/search-form'
import { listAddress, postLists, type PostList } from './lists'
import type { PostSummary } from './post'
import { few, TopicLinks } from './topic-links'
import { WriteBand } from './write-band'

export const guideLists = (posts: PostSummary[]) => postLists(posts, { size: 12 })

export function GuideList({ posts, list }: { posts: PostSummary[]; list: PostList }) {
  return (
    <>
      <PageTop
        title="Guides"
        intro="Short steps from the club and its friends. Pick one and follow along."
      >
        {posts.length > few && (
          <>
            <SearchForm label="Search the site" className="w-full max-w-120" />
            <TopicLinks section="guides" posts={posts} selected={list.topic} />
          </>
        )}
      </PageTop>
      <div className="page-width grid grid-cols-1 gap-8 pb-(--kec-layout-section) tablet:gap-10">
        {posts.length === 0 && <EmptySection kind="guides" href="/sign-up" />}
        <ul className="grid gap-4 tablet:grid-cols-2 tablet:gap-6 desktop:grid-cols-3">
          {list.posts.map((post, index) => (
            <li key={post.slug} className="grid">
              <GuideCard post={post} heading="h2" eager={index < 3} />
            </li>
          ))}
        </ul>
        <Pagination
          page={list.page}
          pages={list.pages}
          href={(page) => listAddress('guides', list.topic, page)}
        />
      </div>
      <WriteBand
        color="bg-brand"
        title="Know something useful?"
        text="Write a guide with us. Ask for a writer account. We check every guide before it goes online."
        button="Write a guide"
      />
    </>
  )
}
