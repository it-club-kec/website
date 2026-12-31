import 'server-only'
import { pictureColumns } from '@/features/media/queries'
import { must } from '@/lib/db/must'
import { sessionDb, type SessionDb } from '@/lib/db/session'
import { yakColumns, yakOf, type Member } from './person'
import { realPhoto } from './real-photo'
import type { PersonWords, StaffYear } from './team-words'
import { yearName } from './year-name'

export type StaffMember = Member & { personId: number }

const person = `id, name, quote, ${yakColumns}, github_url, linkedin_url, public_email,
  old:media(${pictureColumns}, state, deleted_at), real:person_photos(file)` as const

/** Newest first, drafts too. */
export async function staffYears(): Promise<StaffYear[]> {
  const rows = must(
    await (
      await sessionDb()
    )
      .from('club_years')
      .select('id, slug, state, version, members:year_members(count)')
      .order('slug', { ascending: false })
      .limit(100),
  )
  return rows.map(({ id, slug, state, version, members }) => ({
    id,
    slug,
    name: yearName(slug),
    isLive: state === 'published',
    version,
    people: members[0]?.count ?? 0,
  }))
}

type PersonRow = Parameters<typeof yakOf>[0] & {
  id: number
  name: string
  quote: string | null
  github_url: string | null
  linkedin_url: string | null
  public_email: string | null
  real: Parameters<typeof realPhoto>[0]['real']
  old:
    | (NonNullable<Parameters<typeof realPhoto>[0]['old']> & {
        state: string
        deleted_at: string | null
      })
    | null
}

/** A picture in the trash shows nowhere. */
const photoOf = ({ real, old }: Pick<PersonRow, 'real' | 'old'>) =>
  realPhoto({ real, old: old?.state === 'ready' && !old.deleted_at ? old : null })

const toMember = (
  row: PersonRow,
  place: { id: number; title: string; group: string },
): StaffMember => ({
  ...place,
  personId: row.id,
  name: row.name,
  quote: row.quote,
  yak: yakOf(row),
  photo: photoOf(row),
  links: { github: row.github_url, linkedin: row.linkedin_url, email: row.public_email },
})

export async function staffTeam(yearId: number): Promise<StaffMember[]> {
  const rows = must(
    await (
      await sessionDb()
    )
      .from('year_members')
      .select(`id, title, team_group, person:people(${person})`)
      .eq('year_id', yearId)
      .order('sort_order')
      .order('id')
      .limit(200),
  )
  return rows.map(({ id, title, team_group, person }) =>
    toMember(person, { id, title, group: team_group }),
  )
}

/** People who lost their last year, such as after a draft was deleted. No page shows them. */
export async function peopleWithoutYear(): Promise<StaffMember[]> {
  const rows = must(
    await (
      await sessionDb()
    )
      .from('people')
      .select(`${person}, places:year_members(id)`)
      .is('places', null)
      .order('name')
      .limit(200),
  )
  return rows.map((row) => toMember(row, { id: row.id, title: '', group: '' }))
}

export async function personToEdit(db: SessionDb, id: number) {
  const row = must(
    await db
      .from('people')
      .select(
        `version, photo_id, ${person}, places:year_members(year_id, title, team_group, year:club_years(slug))`,
      )
      .eq('id', id)
      .maybeSingle(),
  )
  if (!row) return null
  const words: PersonWords = {
    name: row.name,
    ...yakOf(row),
    photoId: String(row.old && photoOf({ real: null, old: row.old }) ? row.old.id : ''),
    quote: row.quote ?? '',
    github: row.github_url ?? '',
    linkedin: row.linkedin_url ?? '',
    email: row.public_email ?? '',
    places: row.places
      .toSorted((a, b) => b.year.slug.localeCompare(a.year.slug))
      .map(({ year_id, title, team_group }) => ({
        year: String(year_id),
        title,
        group: team_group,
      })),
  }
  return { id: row.id, version: row.version, words, photo: photoOf(row) }
}

/** What people wrote before, to choose from while typing. */
export async function usedWords() {
  const rows = must(
    await (
      await sessionDb()
    )
      .from('year_members')
      .select('title, team_group')
      .order('id', { ascending: false })
      .limit(500),
  )
  return {
    titles: [...new Set(rows.map(({ title }) => title))].toSorted(),
    groups: [...new Set(rows.map(({ team_group }) => team_group))].toSorted(),
  }
}

/** Where else the photo of a person stands, because it leaves those places too. */
export async function otherUses(photoId: number, name: string) {
  const uses = must(await (await sessionDb()).rpc('media_uses', { p_id: photoId }))
  return uses
    .filter(({ kind, title }) => kind !== 'person' || title !== name)
    .map(({ title }) => title)
}
