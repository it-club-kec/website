import type { Picture } from '@/lib/picture'
import { pictureSizes } from './card'

export type Partner = { name: string; logo: Picture }

/** Logos stay on white in both themes, so each keeps its own colors. */
export function PartnerStrip({
  title = 'With support from',
  partners,
}: {
  title?: string
  partners: Partner[]
}) {
  if (partners.length === 0) return null
  return (
    <section className="grid grid-cols-1 gap-4">
      <h2 className="type-label-lg text-muted">{title}</h2>
      <ul className="flex flex-wrap gap-4">
        {partners.map(({ name, logo }) => (
          <li
            key={name}
            className="grid h-18 w-40 max-w-full grid-cols-1 place-items-center border border-default bg-neutral-0 px-3"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              {...pictureSizes(logo, '136px')}
              src={logo.src}
              width={logo.width}
              height={logo.height}
              alt={name}
              loading="lazy"
              decoding="async"
              className="h-12 w-34 max-w-full object-contain"
            />
          </li>
        ))}
      </ul>
    </section>
  )
}
