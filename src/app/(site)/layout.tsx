import { RootDocument } from '@/app/root-document'
import { SiteFrame } from '@/components/layout/site-frame'
import { openingScript } from '@/components/motion/first-opening'
import { baseMetadata, baseViewport } from '../metadata'

export const metadata = baseMetadata
export const viewport = baseViewport

export default function SiteLayout({ children }: LayoutProps<'/'>) {
  return (
    <RootDocument script={openingScript}>
      <SiteFrame>{children}</SiteFrame>
    </RootDocument>
  )
}
