import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { PersonEditor } from '@/features/people/person-editor'
import { staffYears, usedWords } from '@/features/people/staff'

export const metadata: Metadata = { title: 'Add a person' }
export const instant = false

export default staffPage<PageProps<'/dashboard/team/new'>>(
  { right: 'pages' },
  async ({ searchParams }) => {
    const [{ year }, years, known] = await Promise.all([searchParams, staffYears(), usedWords()])
    return (
      <PersonEditor
        person={null}
        year={years.find(({ slug }) => slug === year) ?? years[0]}
        years={years}
        known={known}
      />
    )
  },
)
