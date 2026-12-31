import type { Metadata } from 'next'
import { Mark } from '@/components/layout/logo'
import { FeedbackScreen } from '@/features/feedback/feedback-screen'
import { siteSettings } from '@/features/site/queries'

export const metadata: Metadata = { title: 'How was it?', robots: { index: false } }

export default async function FeedbackPage() {
  const { formsOn, discordUrl } = await siteSettings()
  return (
    <div className="overflow-clip">
      <div className="page-width section-space">
        <FeedbackScreen
          formsOn={formsOn}
          discordUrl={discordUrl}
          mark={
            <Mark
              main="fill-(--kec-border-default)"
              accent="fill-(--kec-bg-brand)"
              className="pointer-events-none absolute top-22 -left-50 w-160"
            />
          }
        />
      </div>
    </div>
  )
}
