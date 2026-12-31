import { cx } from '@/lib/cx'
import { described, movesOf, uses } from './yak'
import life from './yak-life.module.css'
import type { Part } from './yak-parts'
import { plainYak, type YakStyle } from './yak-style'

export type YakTone = keyof typeof tones

const tones = {
  ink: 'bg-neutral-700',
  volt: 'bg-brand',
  pale: 'bg-volt-100',
  gray: 'bg-(--kec-neutral-200)',
}

/** In the order Figma uses them in a grid: `yakTones[index % yakTones.length]`. */
export const yakTones = Object.keys(tones) as YakTone[]

const hairColor: Record<YakStyle['hairColor'], string> = {
  dark: '',
  orange:
    '[--yak-h1:var(--kec-ember-500)] [--yak-h2:var(--kec-ember-300)] [--yak-h3:var(--kec-volt-400)]',
  white: '[--yak-h1:var(--kec-neutral-0)] [--yak-h2:var(--kec-neutral-200)]',
}
const clothesColor: Record<YakStyle['clothesColor'], string> = {
  black: '',
  white:
    '[--yak-c1:var(--kec-neutral-0)] [--yak-c2:var(--kec-neutral-700)] [--yak-c3:var(--kec-neutral-900)]',
  orange:
    '[--yak-c1:var(--kec-ember-500)] [--yak-c3:var(--kec-neutral-900)] [--yak-c4:var(--kec-neutral-0)]',
}

/** A member, drawn as a yak. */
export function YakPortrait({
  yak = plainYak,
  tone = 'volt',
  alt = '',
  className = 'w-full',
}: {
  yak?: YakStyle
  tone?: YakTone
  alt?: string
  className?: string
}) {
  const eyes = '120 97'
  const parts: Part[] = [
    { id: `c-${yak.clothes}` },
    { id: 'ear-left', around: '60 70' },
    { id: 'ear-right', around: '180 70' },
    { id: 'head' },
    { id: `h-${yak.hair}` },
  ]
  if (yak.face !== 'grin') parts.push({ id: `eyes-${yak.face}`, around: eyes })
  if (yak.lashes) parts.push({ id: `lashes-${yak.face}`, around: eyes })
  parts.push({ id: `face-${yak.face}` })
  if (yak.glasses !== 'none') parts.push({ id: `glasses-${yak.glasses}` })
  if (yak.extra !== 'none') parts.push({ id: `extra-${yak.extra}` })
  const drawing = uses('portrait', parts)
  return (
    <svg
      viewBox="0 0 240 240"
      data-moves={movesOf(parts)}
      className={cx(
        'h-auto',
        life.yak,
        tones[tone],
        hairColor[yak.hairColor],
        clothesColor[yak.clothesColor],
        className,
      )}
      {...described(alt)}
    >
      {tone === 'ink' && (
        <g className="stroke-neutral-0" strokeWidth={8} strokeLinejoin="round">
          {drawing}
        </g>
      )}
      {drawing}
    </svg>
  )
}
