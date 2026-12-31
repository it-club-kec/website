import type { ReactElement } from 'react'
import { expect, test, vi } from 'vitest'
import AnyOtherAddress, { generateStaticParams } from '@/app/(site)/[...address]/page'
import ArticlePage from '@/app/(site)/blog/[slug]/page'
import GuidePage from '@/app/(site)/guides/[slug]/page'

vi.mock('@/features/posts/queries', () => ({
  postBySlug: async () => null,
  publishedPosts: async () => [],
}))
vi.mock('./queries', () => ({
  pageBySlug: async () => null,
  publishedPages: async () => [{ slug: 'house-rules' }],
  redirects: async () => [
    { from: '/guides/old', to: '/guides/new' },
    { from: '/blog/old', to: '/blog/new' },
    { from: '/old', to: '/new' },
    { from: '/a//b', to: '/new' },
    { from: '/sitemap.xml', to: '/new' },
  ],
}))

type Part = ReactElement<{ children: Part }, (props: object) => Part>
/** What `MovedOrNotFound` in this page answers. */
async function answerOf(page: Promise<unknown>) {
  const { type, props } = (await page) as Part
  const waiting = type(props).props.children
  return waiting.type(waiting.props)
}
const at = <Params>(params: Params) => ({
  params: Promise.resolve(params),
  searchParams: Promise.resolve({}),
})

test.each([
  ['/guides/new', () => GuidePage(at({ slug: 'old' }))],
  ['/blog/new', () => ArticlePage(at({ slug: 'old' }))],
  ['/new', () => AnyOtherAddress(at({ address: ['old'] }))],
])('an old address moves to %s', async (target, page) => {
  await expect(answerOf(page())).rejects.toMatchObject({
    digest: expect.stringMatching(new RegExp(`;${target};307;`)),
  })
})

test('an address nobody knows is a 404', async () => {
  await expect(answerOf(GuidePage(at({ slug: 'never' })))).rejects.toMatchObject({
    digest: expect.stringContaining('404'),
  })
})

test('an odd row in the redirects cannot stop a build', async () => {
  const addresses = (await generateStaticParams()).map(({ address }) => address.join('/'))
  expect(addresses).toEqual(['notices', 'house-rules'])
})
