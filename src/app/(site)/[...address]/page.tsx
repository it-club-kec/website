import { pageMetadata } from '@/app/metadata'
import { PageTop } from '@/components/layout/page-top'
import { MovedOrNotFound } from '@/features/site/moved'
import { oldSite } from '@/features/site/new-address'
import { PageSections } from '@/features/site/page-sections'
import { pageBySlug, publishedPages } from '@/features/site/queries'
import type { ShownBlock } from '@/lib/blocks-shown'

type Props = PageProps<'/[...address]'>

// Waits for the answer, so a wrong address says 404 and an old one 307 from the first visit on.
export const ensureStatic = 'navigation'
export const instant = false

export async function generateStaticParams() {
  // Not the redirects that staff can add: one odd address in there would stop every build.
  const moved = oldSite.map(({ from }) => from.slice(1))
  const written = (await publishedPages()).map(({ slug }) => slug)
  return [...moved, ...written].map((path) => ({ address: path.split('/') }))
}

/** The first text of the page, cut after a whole word. */
function firstWords(blocks: ShownBlock[]) {
  const first = blocks.find((block) => block.type === 'text')
  const words = first?.text.map(({ text }) => text).join('')
  return words && words.length > 160 ? `${words.slice(0, 157).replace(/\s+\S*$/, '')}...` : words
}

/** A page that starts with plain words has them under its title. A link in there keeps them below. */
function plainStart([first]: ShownBlock[]) {
  if (first?.type !== 'text' || first.text.some(({ link }) => link)) return undefined
  return first.text.map(({ text }) => text).join('')
}

const pathOf = async ({ params }: Props) => (await params).address.join('/')

export async function generateMetadata(props: Props) {
  const path = await pathOf(props)
  const page = await pageBySlug(path)
  if (!page) return { title: 'Page not found' }
  return pageMetadata({
    title: page.title,
    description: firstWords(page.blocks),
    path: `/${path}`,
  })
}

/** Every address that no other page has: a page that staff wrote, an old address, or nothing. */
export default async function AnyOtherAddress(props: Props) {
  const path = await pathOf(props)
  const page = await pageBySlug(path)
  if (!page) return <MovedOrNotFound path={`/${path}`} />
  const intro = plainStart(page.blocks)
  return (
    <>
      <PageTop title={page.title} intro={intro} />
      <div className="page-width pb-(--kec-layout-section)">
        <PageSections blocks={intro ? page.blocks.slice(1) : page.blocks} label={page.title} />
      </div>
    </>
  )
}
