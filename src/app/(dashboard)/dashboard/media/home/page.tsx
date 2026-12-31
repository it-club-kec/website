import type { Metadata } from 'next'
import { ButtonLink } from '@/components/button'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { ClubLifeForm } from '@/features/home/club-life-form'
import { readClubLife } from '@/features/home/read-club-life'
import { lifeRights, MediaTabs } from '@/features/media/media-tabs'

export const metadata: Metadata = { title: 'Life in the club' }
export const instant = false

export default staffPage<PageProps<'/dashboard/media/home'>>(lifeRights, async ({ staff }) => {
  const { chosen, latest } = await readClubLife()
  return (
    <>
      <PageHead
        title="Media"
        text="The three photos in “Life in the club” on Home. A place without a choice shows the latest photo of a published album, or else the picture of an event."
      >
        <ButtonLink href="/" variant="secondary" size="md">
          Open Home
        </ButtonLink>
      </PageHead>
      <MediaTabs staff={staff} current="Life in the club" />
      <ClubLifeForm
        key={chosen.map((picture) => picture?.id ?? 0).join()}
        chosen={chosen}
        latest={latest}
      />
    </>
  )
})
