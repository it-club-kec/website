import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { life, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { isSlug } from '@/lib/slug'
import { realPhoto } from './real-photo'
import { yakColumns, yakOf, type ClubYear, type YearTeam } from './person'
import { yearName } from './year-name'

const toYear = (slug: string): ClubYear => ({ slug, name: yearName(slug) })

export async function clubYears(): Promise<ClubYear[]> {
  'use cache'
  cacheLife(life.edits)
  cacheTag(tags.people())
  const rows = must(
    await publicDb.from('club_years').select('slug').order('slug', { ascending: false }).limit(50),
  )
  return rows.map(({ slug }) => toYear(slug))
}

export async function clubYear(slug: string): Promise<YearTeam | null> {
  'use cache'
  if (!isSlug(slug)) return null
  cacheLife(life.faces)
  cacheTag(tags.people(), tags.year(slug), tags.media())
  const row = must(
    await publicDb
      .from('club_years')
      .select(
        `slug, members:year_members(id, title, team_group, person:people(
          name, quote, ${yakColumns}, github_url, linkedin_url, public_email,
          old:media(bucket, path, alt, width, height), real:person_photos(file)))`,
      )
      .eq('slug', slug)
      .order('sort_order', { referencedTable: 'members' })
      .order('id', { referencedTable: 'members' })
      .limit(200, { referencedTable: 'members' })
      .maybeSingle(),
  )
  if (!row) return null
  return {
    ...toYear(row.slug),
    members: row.members.map(({ id, title, team_group, person }) => ({
      id,
      name: person.name,
      title,
      group: team_group,
      quote: person.quote,
      yak: yakOf(person),
      photo: realPhoto(person),
      links: {
        github: person.github_url,
        linkedin: person.linkedin_url,
        email: person.public_email,
      },
    })),
  }
}

/** How many run the club now. Only a number, so it may be kept longer than the people. */
export async function teamSize() {
  'use cache'
  cacheLife(life.edits)
  const [newest] = await clubYears()
  const team = newest && (await clubYear(newest.slug))
  return team?.members.length ?? 0
}
