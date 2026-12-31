import { pageMetadata } from '@/app/metadata'
import { publicPages } from '@/app/public-pages'
import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { collegeMap } from '@/components/layout/nav'
import { ExternalLink } from '@/components/link'
import { ContactForm } from '@/features/messages/contact-form'
import { messageTopics } from '@/features/messages/schema'
import { DiscordButton } from '@/features/site/discord-button'
import { siteSettings } from '@/features/site/queries'
import { SwitchedOff } from '@/features/site/switched-off'

export const metadata = pageMetadata(publicPages.contact)

const topics = Object.entries(messageTopics).map(([value, label]) => ({ value, label }))

export default async function ContactPage() {
  const { discordUrl, place, socialName, answerTime, formsOn } = await siteSettings()
  const facts: { id: string; icon: IconName; label: string; value: string }[] = [
    { id: 'place', icon: 'location-on', label: 'Place', value: place },
    { id: 'social', icon: 'link', label: 'Social', value: socialName },
    { id: 'answer-time', icon: 'schedule', label: 'Answer time', value: answerTime },
  ]
  return (
    <div className="page-width grid grid-cols-1 gap-10 section-space desktop:grid-cols-[minmax(0,23fr)_minmax(0,25fr)] desktop:items-start desktop:gap-20">
      <div className="grid grid-cols-1 justify-items-start gap-6">
        <h1 className="w-full type-display-xl">Contact us</h1>
        <p className="type-body-lg text-muted">{publicPages.contact.description}</p>
        <ul className="grid w-full grid-cols-1 gap-6">
          {facts
            .filter(({ value }) => value)
            .map(({ id, icon, label, value }) => (
              <li key={id} id={id} className="flex scroll-mt-6 items-center gap-6">
                <Icon name={icon} className="size-8.5 tablet:size-10.5 desktop:size-13.5" />
                <p className="min-w-0">
                  <span className="block type-body-lg text-muted">{label}</span>
                  <span className="block type-heading-lg wrap-anywhere">{value}</span>
                  {id === 'place' && (
                    <ExternalLink href={collegeMap}>Open in Google Maps</ExternalLink>
                  )}
                </p>
              </li>
            ))}
        </ul>
        <DiscordButton href={discordUrl} />
      </div>
      <div className="border border-default bg-surface p-[min(1.5rem,6vw)]">
        {formsOn ? <ContactForm topics={topics} /> : <SwitchedOff what="This form" />}
      </div>
    </div>
  )
}
