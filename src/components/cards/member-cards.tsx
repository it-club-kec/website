import { YakPortrait, type YakTone } from '@/components/art/yak-portrait'
import { Avatar } from '@/components/avatar'
import { Icon } from '@/components/icon'
import type { IconName } from '@/components/icon-names'
import { cx } from '@/lib/cx'
import { AnyLink, isSafe } from './any-link'
import { cardBase, CardLink, cardSpace, type Heading } from './card'
import { PhotoSpot } from './photo-spot'
import type { Member } from '@/features/people/person'

type Props = {
  member: Member
  /** Behind the yak. Give the next one to each card in a grid. */
  tone?: YakTone
  heading?: Heading
}

/** The mascot is what people see. The photo comes only when somebody asks for it. */
function Portrait({ member, tone, small }: Omit<Props, 'heading'> & { small?: boolean }) {
  const yak = <YakPortrait yak={member.yak} tone={tone} />
  if (!member.photo) return yak
  return (
    <PhotoSpot key={member.photo.src} name={member.name} photo={member.photo} small={small}>
      {yak}
    </PhotoSpot>
  )
}

function Links({ member, look }: { member: Member; look: string }) {
  const { github, linkedin, email } = member.links
  const links: [string, IconName, string][] = [
    ['GitHub', 'brand-github', github ?? ''],
    ['LinkedIn', 'brand-linkedin', linkedin ?? ''],
    ['Email', 'mail', email ? `mailto:${email}` : ''],
  ]
  const filled = links.filter(([, , href]) => isSafe(href))
  if (filled.length === 0) return null
  return (
    <ul className="relative flex flex-wrap gap-2">
      {filled.map(([label, icon, href]) => (
        <li key={label}>
          <AnyLink
            href={href}
            className={cx(
              'grid touch-target place-items-center transition-[background-color,border-color,color,scale] duration-hover active:scale-97 active:duration-press motion-reduce:active:scale-100',
              look,
            )}
          >
            <Icon name={icon} />
            <span className="sr-only">
              {member.name}, {label}
            </span>
          </AnyLink>
        </li>
      ))}
    </ul>
  )
}

export function MemberCard({ member, tone, heading: Title = 'h3' }: Props) {
  return (
    <article
      className={cx(
        cardBase,
        cardSpace,
        'grid grid-cols-1 content-start justify-items-start gap-4 border border-default bg-surface',
      )}
    >
      <Avatar size="lg" art={<Portrait member={member} tone={tone} />} />
      <div className="grid w-full grid-cols-1 gap-1">
        <Title className="type-heading-sm">{member.name}</Title>
        <p className="type-body-sm text-muted">{member.title}</p>
      </div>
      <Links
        member={member}
        look="size-10 border border-control bg-quiet hover:border-strong hover:bg-quiet-hover active:bg-quiet-pressed"
      />
    </article>
  )
}

/** With `href` the card leads somewhere, such as to the form of this person in the dashboard. */
export function TeamCard({ member, tone, heading: Title = 'h3', href }: Props & { href?: string }) {
  return (
    <article className={cx(cardBase, 'group relative grid grid-cols-1 content-start gap-4')}>
      <div className="relative [clip-path:polygon(0_0,100%_0,100%_100%,23.84%_100%,0_76.16%)]">
        <Portrait member={member} tone={tone} small={Boolean(href)} />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2.5 origin-left scale-x-0 bg-brand transition-[scale] duration-card group-hover:scale-x-100 motion-reduce:transition-none"
        />
      </div>
      <div>
        <Title className="type-heading-sm">
          {href ? <CardLink href={href}>{member.name}</CardLink> : member.name}
        </Title>
        <p className="type-body-md text-muted">{member.title}</p>
        {member.quote && <p className="mt-2 type-body-sm text-muted">“{member.quote}”</p>}
      </div>
      <Links
        member={member}
        look="size-9 border border-transparent bg-subtle group-hover:border-strong hover:border-transparent hover:bg-brand hover:text-on-brand"
      />
    </article>
  )
}
