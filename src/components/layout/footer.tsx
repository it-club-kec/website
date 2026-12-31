import type { Route } from 'next'
import Link from 'next/link'
import { footerLinks } from '@/features/site/queries'
import { Icon } from '../icon'
import { Logo } from './logo'
import { footerGroups } from './nav'

const line =
  'before:absolute before:inset-x-0 before:bottom-1.5 before:h-0.5 before:origin-left before:scale-x-0 before:bg-strong before:transition-transform before:duration-line hover:before:scale-x-100 active:before:scale-x-100 motion-reduce:before:transition-none'

const look = `inline-flex min-h-10 touch-target items-center transition-colors duration-hover active:text-default/64 ${line}`

/** Always dark, in both themes. Pages that the club wrote itself follow the links of the club. */
export async function Footer() {
  const { social, written } = await footerLinks()
  const [club, ...others] = footerGroups
  const groups = [
    {
      ...club!,
      links: [...club!.links, ...written.map((link) => ({ ...link, href: link.href as Route }))],
    },
    ...others,
  ]
  return (
    <footer data-theme="dark" className="border-t border-default bg-canvas text-default">
      <div className="page-width grid gap-12 pt-12 pb-8 tablet:pt-16 tablet:pb-10">
        <div className="flex flex-col gap-10 tablet:flex-row tablet:justify-between">
          <div className="grid content-start gap-6">
            <Logo layout="lockup" className="w-48 max-w-full" />
            <ul className="flex flex-wrap gap-2">
              {social.map(({ label, href, icon }) => (
                <li key={label}>
                  <a
                    href={href}
                    aria-label={label}
                    className="grid size-12 touch-target place-items-center border border-control bg-quiet transition-[background-color,border-color,scale] duration-hover hover:border-strong hover:bg-quiet-hover active:scale-97 active:bg-quiet-pressed active:duration-press motion-reduce:active:scale-100 tablet:size-10"
                  >
                    <Icon name={icon} size="lg" className="tablet:size-5" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-10 desktop:gap-20">
            {groups.map(({ title, links }) => (
              <div key={title} className="grid content-start gap-1">
                <h2 className="type-label-md text-muted">{title}</h2>
                <ul className="grid gap-1">
                  {links.map(({ label, href }) => (
                    <li key={label}>
                      {href.startsWith('https:') ? (
                        <a href={href} target="_blank" rel="noopener noreferrer" className={look}>
                          {label}
                          <span className="sr-only"> (opens in a new tab)</span>
                        </a>
                      ) : (
                        <Link href={href} prefetch={false} className={look}>
                          {label}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </div>
        <p className="border-t border-default pt-6 type-body-sm text-muted">© KEC IT Club</p>
      </div>
    </footer>
  )
}
