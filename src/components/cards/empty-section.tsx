import { Yak, type YakPose } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { AnyLink } from './any-link'

const kinds = {
  events: {
    pose: 'sleep',
    title: 'No events right now',
    message: 'Join our Discord to hear about the next one.',
    button: 'Join our Discord',
  },
  guides: {
    pose: 'read',
    title: 'No guides yet',
    message: 'The first one could be yours. We check it, then put it online.',
    button: 'Write a guide',
  },
  blog: {
    pose: 'send',
    title: 'No articles yet',
    message: 'The first story could be yours. We check it, then put it online.',
    button: 'Write for us',
  },
  gallery: {
    pose: 'flashlight',
    title: 'No photos yet',
    message: 'They show up here when we add photos of an event.',
    button: 'See events',
  },
  scores: {
    pose: 'climb',
    title: 'No scores yet',
    message: 'The board fills up while an event is on.',
    button: 'See the events',
  },
  challenges: {
    pose: 'locked',
    title: 'Challenges are locked',
    message: 'They open when the CTF starts.',
    button: 'Read the guide',
  },
} satisfies Record<string, { pose: YakPose; title: string; message: string; button: string }>

export type EmptyKind = keyof typeof kinds

export function EmptySection({
  kind,
  href,
  heading: Title = 'h2',
  ...words
}: {
  kind: EmptyKind
  /** Without an address there is no button. */
  href?: string
  heading?: 'h2' | 'h3'
  title?: string
  message?: string
  button?: string
}) {
  const { pose, title, message, button } = { ...kinds[kind], ...words }
  return (
    <div className="@container grid min-w-0 break-inside-avoid border border-default bg-surface">
      <div className="flex flex-col gap-6 p-[min(1.5rem,7.5vw)] @2xl:flex-row @2xl:items-center @2xl:gap-12 @2xl:p-10">
        <Yak pose={pose} className="w-54 max-w-full @2xl:w-64 @2xl:shrink-0" />
        {/* In a wide box the button stands at the right edge, so no half of it is empty. */}
        <div className="flex min-w-0 grow flex-col items-start gap-6 @5xl:flex-row @5xl:items-center @5xl:justify-between @5xl:gap-12">
          <div className="grid min-w-0 grid-cols-1 gap-2">
            <Title className="type-heading-lg">{title}</Title>
            <p className="type-body-lg text-muted">{message}</p>
          </div>
          {href && (
            <span className="max-w-full @5xl:shrink-0">
              <AnyLink as={ButtonLink} href={href}>
                {button}
              </AnyLink>
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
