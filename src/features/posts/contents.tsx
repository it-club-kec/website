'use client'

import { useEffect, useRef, useState } from 'react'
import { cx } from '@/lib/cx'

const topOf = (title: Element) => title.getBoundingClientRect().top
const atPageEnd = () => scrollY + innerHeight >= document.documentElement.scrollHeight - 1

/** The steps of a guide. The one being read is marked: the last heading above the upper third of the screen. */
export function Contents({ headings }: { headings: { id: string; text: string }[] }) {
  const [current, setCurrent] = useState(headings[0]?.id)
  const nav = useRef<HTMLElement>(null)

  useEffect(() => {
    const titles = headings.flatMap(({ id }) => document.getElementById(id) ?? [])
    const mark = () => {
      const passed = titles.filter((title) => topOf(title) < innerHeight / 3)
      // Several short steps fit up there, so the one that was clicked counts until it is scrolled away.
      const clicked = titles.find((title) => title.matches(':target') && topOf(title) >= 0)
      const stays = clicked && (passed.includes(clicked) || atPageEnd())
      setCurrent((stays ? clicked : (passed.at(-1) ?? titles[0]))?.id)
    }
    const watcher = new IntersectionObserver(mark, { rootMargin: '0px 0px -67%' })
    titles.forEach((title) => watcher.observe(title))
    addEventListener('hashchange', mark)
    return () => {
      watcher.disconnect()
      removeEventListener('hashchange', mark)
    }
  }, [headings])

  // A long list scrolls by itself. It moves only when the marked step is out of sight, never under the pointer.
  useEffect(() => {
    const link = nav.current?.querySelector<HTMLElement>('[aria-current]')
    if (!nav.current || !link) return
    const { scrollTop, clientHeight } = nav.current
    const place = link.offsetTop - scrollTop
    if (place < 0 || place + link.offsetHeight > clientHeight)
      nav.current.scrollTop = link.offsetTop - clientHeight / 2
  }, [current])

  return (
    <nav
      ref={nav}
      aria-label="On this page"
      className="desktop:sticky desktop:top-10 desktop:max-h-[calc(100dvh-5rem)] desktop:w-70 desktop:shrink-0 desktop:self-start desktop:overflow-y-auto"
    >
      <p className="mb-1 type-label-md text-muted">On this page</p>
      <ol className="grid grid-cols-1 gap-1 wrap-anywhere">
        {headings.map(({ id, text }) => (
          <li key={id}>
            <a
              href={`#${id}`}
              aria-current={id === current ? 'location' : undefined}
              className={cx(
                'flex min-h-11 items-center border-l px-4 py-2 type-label-lg transition-colors duration-hover active:opacity-64',
                id === current
                  ? 'border-strong text-default'
                  : 'border-default text-muted hover:border-strong hover:text-default',
              )}
            >
              {text}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  )
}
