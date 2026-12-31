import { Icon } from '@/components/icon'
import { cx } from '@/lib/cx'
import { AnyLink } from './any-link'
import { LiveBadge } from './live-badge'

const Both = ({ short, long }: { short: string; long: string }) =>
  short === long ? (
    long
  ) : (
    <>
      <span className="tablet:hidden">{short}</span>
      <span className="hidden tablet:inline">{long}</span>
    </>
  )

/** Without a message the yak still needs something to stand on. */
export const PlainStrip = () => <div aria-hidden="true" data-floor className="h-3 bg-brand" />

/** One message under the first screen of Home. It never moves and has one link. The page decides what it says. */
export function HomeStrip({
  label,
  shortLabel = label,
  text,
  shortText = text,
  link,
  narrow = false,
}: {
  /** In the small black badge, such as "Next" or "Closes in 3 days". Without it a calendar shows. */
  label?: string | null
  text: string
  /** The same two for phones, where about 12 and 25 letters fit. */
  shortLabel?: string | null
  shortText?: string
  link?: { label: string; href: string } | null
  /** For a preview in a small box: it breaks into lines as on a phone. */
  narrow?: boolean
}) {
  return (
    <div className="bg-brand text-on-brand">
      <div
        className={cx(
          'flex min-h-18 flex-wrap items-center gap-x-4 gap-y-2 py-4 wrap-anywhere',
          narrow ? 'px-4' : 'page-width tablet:flex-nowrap',
        )}
      >
        {label ? (
          <LiveBadge>
            <Both short={shortLabel ?? label} long={label} />
          </LiveBadge>
        ) : (
          <Icon name="event" size="lg" />
        )}
        {/* On a phone a long message needs most of the line, so the link moves below it. */}
        <p
          className={cx(
            'flex-1 type-label-lg',
            shortText.length > 25 ? 'min-w-[min(12rem,100%)]' : 'min-w-20',
          )}
        >
          <Both short={shortText} long={text} />
        </p>
        {link && (
          <AnyLink
            href={link.href}
            prefetch={false}
            className="group inline-flex min-h-10 max-w-full touch-target items-center gap-2 pr-1 type-label-lg outline-(--kec-neutral-900) before:absolute before:inset-x-0 before:bottom-1.5 before:h-0.5 before:origin-left before:scale-x-0 before:bg-current before:transition-[scale] before:duration-line hover:before:scale-x-100 active:opacity-64 motion-reduce:before:transition-none"
          >
            {link.label}
            <Icon
              name="arrow-forward"
              className="transition-[translate] duration-line motion-safe:group-hover:translate-x-1"
            />
          </AnyLink>
        )}
      </div>
    </div>
  )
}
