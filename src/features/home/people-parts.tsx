import { connection } from 'next/server'
import type { ReactNode } from 'react'
import { Yak, type YakPose } from '@/components/art/yak'
import { pages } from '@/components/layout/nav'
import { SectionHeading } from '@/components/layout/section-heading'
import { clubYear, clubYears } from '@/features/people/queries'
import { TeamGrid, teamRow } from '@/features/people/team-grid'
import { cx } from '@/lib/cx'
import type { LifePicture } from './club-life'
import { LifePhoto } from './life-photo'
import { clubLife } from './queries'
import { logProblem } from '@/lib/log'

/**
 * Photos of people may be kept for one hour only, and Home has to stay open for days without the
 * database. So these two parts are made for each visit and are no part of the prebuilt page.
 */
async function forThisVisit<T>(read: () => Promise<T>): Promise<T | null> {
  await connection()
  try {
    return await read()
  } catch {
    logProblem('home.people_unavailable')
    return null
  }
}

const small = '(width >= 75rem) 411px, (width >= 48rem) 33vw, 50vw'
const tiles: { pose: YakPose; theme: 'light' | 'dark'; look: string; sizes: string }[] = [
  {
    pose: 'climb',
    theme: 'dark',
    look: 'bg-surface col-span-2 tablet:row-span-2 tablet:aspect-auto',
    sizes: '(width >= 75rem) 846px, (width >= 48rem) 66vw, 100vw',
  },
  { pose: 'send', theme: 'light', look: 'bg-brand', sizes: small },
  { pose: 'play', theme: 'light', look: 'bg-accent', sizes: small },
]

/** The yak holds the place of every photo that does not exist yet. */
export function ClubLife({ photos = [] }: { photos?: (LifePicture | null)[] }) {
  return (
    <div className="grid grid-cols-2 gap-3 tablet:grid-cols-3 tablet:gap-6">
      {tiles.map(({ pose, theme, look, sizes }, index) => {
        const photo = photos[index]
        const box = cx('relative aspect-4/3 text-default', look)
        return photo ? (
          <LifePhoto key={pose} photo={photo} sizes={sizes} className={box} />
        ) : (
          <div key={pose} data-theme={theme} className={cx('grid place-items-center', box)}>
            <Yak pose={pose} className="w-3/4" />
          </div>
        )
      })}
    </div>
  )
}

export async function ClubLifeNow() {
  return <ClubLife photos={(await forThisVisit(clubLife)) ?? []} />
}

const Team = ({ children }: { children: ReactNode }) => (
  <section className="page-width grid grid-cols-1 gap-8 section-space tablet:gap-10">
    <SectionHeading
      title="Who runs the club"
      link={{ label: 'Meet the team', href: pages.team.href }}
    />
    {children}
  </section>
)

/** Keeps the room of four cards until they are here. Without JavaScript they never come. */
export const TeamLater = () => (
  <Team>
    <div aria-hidden="true" className={cx(teamRow, 'noscript:hidden')}>
      {[1, 2, 3, 4].map((place) => (
        <div key={place} className="mb-37 aspect-square bg-subtle" />
      ))}
    </div>
  </Team>
)

async function leaders() {
  const [thisYear] = await clubYears()
  const team = thisYear && (await clubYear(thisYear.slug))
  return team?.members.slice(0, 4) ?? []
}

export async function TeamNow() {
  const members = await forThisVisit(leaders)
  if (!members?.length) return null
  return (
    <Team>
      <TeamGrid members={members} />
    </Team>
  )
}
