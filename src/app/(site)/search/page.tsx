import { pageMetadata } from '@/app/metadata'
import { Yak, type YakPose } from '@/components/art/yak'
import { errorScreens } from '@/components/layout/error-screen'
import { StateMessage } from '@/components/layout/state-message'
import { find, type Found } from '@/features/search/find'
import { ResultRow } from '@/features/search/result-row'
import { SearchForm } from '@/features/search/search-form'

export const metadata = {
  ...pageMetadata({
    title: 'Search',
    description: 'Find events, guides, articles and people of KEC IT Club.',
    path: '/search',
  }),
  robots: { index: false },
}

// The page comes in one piece, so the results also show without JavaScript.
export const instant = false

const messages: Record<
  Extract<Found, string> | 'no-results',
  { pose: YakPose; title: string; text: string }
> = {
  'nothing-typed': {
    pose: 'search',
    title: 'What are you looking for?',
    text: 'Type a word and press Enter. We look in events, guides, articles and the team.',
  },
  'one-letter': {
    pose: 'search',
    title: 'One more letter',
    text: 'Type at least two letters, then press Enter.',
  },
  'no-results': {
    pose: 'empty',
    title: 'Nothing found',
    text: 'Check the spelling or try fewer words.',
  },
  'too-many': { pose: 'slow', ...errorScreens['too-many-tries'] },
  broken: {
    pose: 'fix',
    title: 'Search is not working right now',
    text: 'The rest of the site is fine. Try again in a few minutes.',
  },
}

export default async function SearchPage({ searchParams }: PageProps<'/search'>) {
  const words = [(await searchParams).q].flat()[0] ?? ''
  const found = await find(words)
  return (
    <div className="page-width grid grid-cols-1 gap-6 section-space wrap-anywhere">
      <h1 className="type-display-xl">Search</h1>
      <SearchForm label="Search events, guides and articles" words={words} />
      <Answer found={found} />
    </div>
  )
}

function Answer({ found }: { found: Found }) {
  if (typeof found === 'string' || found.length === 0) {
    const { pose, title, text } = messages[typeof found === 'string' ? found : 'no-results']
    return <StateMessage title={title} text={text} art={<Yak pose={pose} />} />
  }
  return (
    <div>
      <p className="mb-6 type-label-lg text-muted">
        {found.length} {found.length === 1 ? 'result' : 'results'}
      </p>
      <ul>
        {found.map((result) => (
          <li key={`${result.kind} ${result.slug} ${result.title}`}>
            <ResultRow result={result} />
          </li>
        ))}
      </ul>
    </div>
  )
}
