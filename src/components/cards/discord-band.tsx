import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { Icon } from '@/components/icon'
import { AnyLink } from './any-link'

const channels = [
  ['announcements', 'New events and reminders'],
  ['help', 'No question is too small'],
  ['find-a-team', 'For hackathons, CTF and games'],
]

/** Dark in both themes. */
export function DiscordBand({
  href,
  title = 'Join the KEC IT Community',
  text = 'Anyone can join, member or not. See new events, ask for help and find people to build with.',
}: {
  href: string
  title?: string
  text?: string
}) {
  return (
    <section
      data-theme="dark"
      aria-labelledby="discord"
      className="bg-surface py-14 text-default desktop:py-20"
    >
      <div className="page-width grid grid-cols-1 items-center gap-10 tablet:grid-cols-2 desktop:grid-cols-[minmax(0,17fr)_minmax(0,13fr)] desktop:gap-20">
        <div className="grid grid-cols-1 justify-items-start gap-6">
          <Icon name="brand-discord" className="size-12 text-accent" />
          <div className="grid gap-2">
            <h2 id="discord" className="type-heading-lg desktop:type-heading-xl">
              {title}
            </h2>
            <p className="type-body-md text-muted desktop:type-body-lg">{text}</p>
          </div>
          <AnyLink as={ButtonLink} href={href}>
            Join our Discord
          </AnyLink>
        </div>
        <div>
          <Yak pose="music" className="w-30 desktop:w-37.5" />
          <ul>
            {channels.map(([name, about]) => (
              <li
                key={name}
                className="grid grid-cols-1 gap-1 border border-default bg-canvas px-4 py-3"
              >
                <span className="type-label-lg"># {name}</span>
                <span className="type-body-sm text-muted">{about}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  )
}
