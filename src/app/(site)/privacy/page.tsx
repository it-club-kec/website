import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { PageTop } from '@/components/layout/page-top'
import { PageSections } from '@/features/site/page-sections'
import { privacyText } from '@/features/site/privacy-text'
import { pageBySlug } from '@/features/site/queries'
import { showBlocks } from '@/lib/blocks-shown'

export const metadata = pageMetadata(publicPages.privacy)

export default async function PrivacyPage() {
  const page = await pageBySlug('privacy')
  const blocks = page?.blocks.length ? page.blocks : await showBlocks(privacyText)
  return (
    <>
      <PageTop title="Privacy" intro={publicPages.privacy.description} />
      <div className="page-width pb-(--kec-layout-section)">
        <PageSections blocks={blocks} label="Privacy" />
      </div>
    </>
  )
}
