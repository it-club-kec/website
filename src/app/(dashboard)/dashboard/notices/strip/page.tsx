import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { publishedEvents } from '@/features/events/queries'
import { stripAt } from '@/features/home/strip'
import { stripToEdit } from '@/features/site/notice-staff'
import { siteSettings } from '@/features/site/queries'
import { StripEditor } from '@/features/site/strip-editor'
import { sessionDb } from '@/lib/db/session'
import { rightNow } from '@/lib/made-at'

export const metadata: Metadata = { title: 'Home strip' }
export const instant = false

export default staffPage({ right: 'pages' }, async () => {
  const [{ version, words }, events, settings, now] = await Promise.all([
    stripToEdit(await sessionDb()),
    publishedEvents(),
    siteSettings(),
    rightNow(),
  ])
  return (
    <StripEditor
      words={words}
      version={version}
      byItself={stripAt(now, {
        strip: { message: null, emptyText: words.emptyText },
        events,
        settings,
      })}
    />
  )
})
