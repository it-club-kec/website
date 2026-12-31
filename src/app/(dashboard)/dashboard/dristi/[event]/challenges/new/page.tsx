import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Breadcrumb } from '@/components/breadcrumb'
import { staffPage } from '@/components/dashboard/staff-page'
import { categoryName } from '@/features/dristi/words'
import { arenaPage } from '@/features/scores/addresses'
import { NewChallengeForm } from '@/features/scores/challenge-form'
import { challengesOf } from '@/features/scores/challenges'
import { arenaOr404 } from '@/features/scores/festivals'
import { inputMoment } from '@/features/scores/moment'

export const metadata: Metadata = { title: 'New challenge' }
export const instant = false

export default staffPage<PageProps<'/dashboard/dristi/[event]/challenges/new'>>(
  { right: 'scores' },
  async ({ params }) => {
    const { id, arena, startsAt, endsAt } = await arenaOr404(params)
    if (arena !== 'ctf') notFound()
    const { challenges } = await challengesOf(id)
    return (
      <>
        <Breadcrumb
          trail={[
            { label: 'CTF', href: arenaPage(id) },
            { label: 'Challenges', href: arenaPage(id, 'challenges') },
          ]}
          current="New"
        />
        <NewChallengeForm
          event={id}
          pictures={[]}
          categories={[...new Set(challenges.map(({ category }) => categoryName(category)))]}
          values={{
            ...{ title: '', slug: '', category: '', points: '100', blocks: '[]' },
            opens: inputMoment(startsAt),
            closes: inputMoment(endsAt),
          }}
        />
      </>
    )
  },
)
