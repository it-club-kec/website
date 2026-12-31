import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { PersonEditor } from '@/features/people/person-editor'
import { otherUses, personToEdit, staffYears, usedWords } from '@/features/people/staff'
import { sessionDb } from '@/lib/db/session'
import { rowId } from '@/lib/row-id'

export const metadata: Metadata = { title: 'Edit a person' }
export const instant = false

export default staffPage<PageProps<'/dashboard/team/[id]'>>(
  { right: 'pages' },
  async ({ params }) => {
    const id = rowId((await params).id)
    const person = id ? await personToEdit(await sessionDb(), id) : null
    if (!person) notFound()
    const { words } = person
    const [years, known, photoAlsoIn] = await Promise.all([
      staffYears(),
      usedWords(),
      words.photoId ? otherUses(Number(words.photoId), words.name) : [],
    ])
    return (
      <PersonEditor
        key={person.id}
        person={person}
        years={years}
        known={known}
        photoAlsoIn={photoAlsoIn}
      />
    )
  },
)
