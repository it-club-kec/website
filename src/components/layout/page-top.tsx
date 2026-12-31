import type { ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { Breadcrumb } from '../breadcrumb'
import { Mark } from './logo'
import type { NavLink } from './nav'

const tones = {
  plain: {
    main: 'fill-(--kec-border-default)',
    accent: 'fill-(--kec-bg-brand)',
    size: '-right-10 w-65 tablet:w-95 desktop:w-130',
    box: '',
  },
  dark: {
    main: 'fill-(--kec-bg-raised)',
    accent: 'fill-(--kec-bg-accent)',
    size: '-right-10 max-tablet:hidden tablet:w-80 desktop:w-130',
    box: 'border-b border-default bg-canvas text-default',
  },
  brand: {
    main: 'fill-(--kec-volt-500)',
    accent: 'fill-(--kec-neutral-900)',
    size: '-right-8 max-tablet:hidden tablet:w-85 desktop:-right-5 desktop:w-140',
    box: 'bg-brand text-on-brand',
  },
}
const themes = { plain: undefined, dark: 'dark', brand: 'light' }

/**
 * The top of an inner page. `plain` follows the theme (Events, Team), `dark` is always dark (a guide, About),
 * `brand` is the volt band of one event. `mark` adds the cropped logo. `aside` stands to the right of the words,
 * and under them on a phone.
 */
export function PageTop({
  title,
  intro,
  tone = 'plain',
  mark = false,
  tight = false,
  trail,
  label,
  aside,
  below,
  children,
}: {
  title: ReactNode
  intro?: ReactNode
  tone?: keyof typeof tones
  mark?: boolean
  /** Less room below, for a page that goes on in the same color. `plain` always does. */
  tight?: boolean
  trail?: NavLink[]
  label?: ReactNode
  aside?: ReactNode
  /** Over the whole width, still in the color of the top. What stands in `aside` stands on it. */
  below?: ReactNode
  children?: ReactNode
}) {
  const look = tones[tone]
  return (
    <div data-theme={themes[tone]} className={cx('relative overflow-clip', look.box)}>
      {mark && (
        <Mark
          main={look.main}
          accent={look.accent}
          className={cx('pointer-events-none absolute -top-10', look.size)}
        />
      )}
      <div
        className={cx(
          'relative page-width section-space',
          (tight || tone === 'plain') && 'pb-10 desktop:pb-12',
        )}
      >
        <div
          className={cx(
            'flex flex-col gap-8 tablet:flex-row tablet:gap-10',
            below ? 'tablet:items-end' : 'tablet:items-center',
          )}
        >
          <div
            className={cx(
              'flex min-w-0 grow flex-col items-start gap-6 wrap-anywhere',
              mark && 'tablet:max-w-105 desktop:max-w-205',
              Boolean(below) && 'tablet:pb-12',
            )}
          >
            {trail && <Breadcrumb trail={trail} current={title} />}
            {label}
            <h1 className="w-full type-display-xl">{title}</h1>
            {intro && (
              <p
                className={cx(
                  'type-body-lg',
                  tone !== 'brand' && 'text-muted',
                  mark && 'desktop:max-w-140',
                )}
              >
                {intro}
              </p>
            )}
            {children}
          </div>
          {aside}
        </div>
        {below}
      </div>
    </div>
  )
}
