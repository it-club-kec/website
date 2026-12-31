import type { ReactNode } from 'react'
import { PageCut } from '../motion/page-cut'
import { Footer } from './footer'
import { Header } from './header'
import { ToTop } from './to-top'

/** The first thing the Tab key reaches. The page needs a `<main id="content" tabIndex={-1}>`. */
export function SkipLink() {
  return (
    <a
      href="#content"
      className="fixed top-2 left-2 z-10 flex h-12 print:hidden -translate-y-20 items-center bg-primary px-6 type-label-lg text-on-primary focus:translate-y-0"
    >
      Skip to content
    </a>
  )
}

/** Owns the one `<main>`. Pages only return their sections. */
export function SiteFrame({
  markCurrent,
  children,
}: {
  markCurrent?: boolean
  children: ReactNode
}) {
  return (
    <div className="flex min-h-dvh flex-col">
      <SkipLink />
      <Header markCurrent={markCurrent} />
      <PageCut>
        <main id="content" tabIndex={-1} className="grow outline-none">
          {children}
        </main>
      </PageCut>
      <Footer />
      <ToTop />
    </div>
  )
}
