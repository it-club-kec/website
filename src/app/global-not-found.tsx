import type { Metadata } from 'next'
import { RootDocument } from '@/app/root-document'
import { NotFoundScreen } from '@/components/layout/not-found-screen'
import { SiteFrame } from '@/components/layout/site-frame'
import { baseMetadata, baseViewport } from './metadata'

export const metadata: Metadata = { ...baseMetadata, title: 'Page not found | KEC IT Club' }
export const viewport = baseViewport

/** Prebuilt once for every wrong address, so the header cannot know which link to mark. */
export default function GlobalNotFound() {
  return (
    <RootDocument>
      <SiteFrame markCurrent={false}>
        <NotFoundScreen />
      </SiteFrame>
    </RootDocument>
  )
}
