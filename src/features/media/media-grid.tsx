'use client'

import { useState } from 'react'
import { byMonth } from '@/lib/months'
import type { MediaCard } from './picture'
import { PictureDetails } from './picture-details'

/** All pictures as a grid for each month. A press on one shows everything about it. */
export function MediaGrid({ cards }: { cards: MediaCard[] }) {
  const [openId, setOpenId] = useState<number | null>(null)
  const [last, setLast] = useState<MediaCard | null>(null)
  const open = cards.find(({ id }) => id === openId)
  if (open && open !== last) setLast(open)
  return (
    <>
      {byMonth(cards, ({ addedAt }) => addedAt).map(({ month, name, rows }) => (
        <section key={month} aria-label={name} className="grid grid-cols-1 gap-3">
          <h2 className="type-heading-sm">{name}</h2>
          <ul className="grid grid-cols-2 gap-3 max-[20rem]:grid-cols-1 tablet:grid-cols-3 tablet:gap-4 desktop:grid-cols-4">
            {rows.map(({ id, src, small, width, height, alt }) => (
              <li key={id} className="min-w-0">
                <button
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setOpenId(id)}
                  className="grid w-full gap-2 text-start hover:*:last:underline"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={small ?? src}
                    alt=""
                    width={width}
                    height={height}
                    loading="lazy"
                    className="aspect-[1.22] w-full bg-surface object-cover"
                  />
                  <span className="line-clamp-2 type-body-sm wrap-anywhere text-muted">{alt}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {last && (
        <PictureDetails card={last} open={open !== undefined} onClose={() => setOpenId(null)} />
      )}
    </>
  )
}
