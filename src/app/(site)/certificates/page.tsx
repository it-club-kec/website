import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { CheckForm } from '@/features/certificates/check-form'
import { siteSettings } from '@/features/site/queries'
import { SwitchedOff } from '@/features/site/switched-off'

export const metadata = pageMetadata(publicPages.certificates)

export default async function CheckPage() {
  const { certificatesOn } = await siteSettings()
  return (
    <div className="page-width grid grid-cols-1 gap-10 section-space">
      <div className="grid grid-cols-1 gap-4">
        <h1 className="type-display-xl">Check a certificate</h1>
        <p className="type-body-lg text-muted">
          Type the number printed on it. Anyone can check, no account needed.
        </p>
      </div>
      {certificatesOn ? <CheckForm /> : <SwitchedOff what="Checking certificates" />}
    </div>
  )
}
