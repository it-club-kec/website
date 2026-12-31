import { cx } from '@/lib/cx'
import { yakFile } from '@/lib/public-env'
import life from './yak-life.module.css'
import { yakParts, type Part, type YakPose } from './yak-parts'

export { yakPoses, type YakPose } from './yak-parts'

export const described = (alt: string) =>
  alt ? { role: 'img', 'aria-label': alt } : ({ 'aria-hidden': true } as const)

/** The small movements that these parts allow. `YakLife` picks one of them now and then. */
export const movesOf = (parts: Part[], isStanding = false) =>
  [
    parts.some(({ id }) => /^(eyes|closed)/.test(id)) && 'blink',
    parts.some(({ id }) => id.startsWith('ear-')) && 'ears',
    parts.some(({ id }) => id.startsWith('arm')) && 'arms',
    parts.some(({ id }) => id === 'marks') && 'marks',
    isStanding && 'lean',
  ]
    .filter(Boolean)
    .join(' ')

export const uses = (file: string, parts: Part[]) =>
  parts.map(({ id, around }) => (
    <use key={id} href={`${yakFile(file)}#${id}`} data-part={id} {...{ transformOrigin: around }} />
  ))

/** Give the width with `className`, the height follows. Its feet are at the bottom edge, so stand it on something. */
export function Yak({
  pose,
  alt = '',
  className = 'w-full',
}: {
  pose: YakPose
  alt?: string
  className?: string
}) {
  const { viewBox, isStanding, parts } = yakParts(pose)
  return (
    <svg
      viewBox={viewBox}
      strokeLinejoin="round"
      data-moves={movesOf(parts, isStanding)}
      className={cx(
        'h-auto overflow-visible',
        // These two sit in a cave that has its own light line.
        !['sleep', 'flashlight'].includes(pose) && 'yak-rim',
        life.yak,
        className,
      )}
      {...described(alt)}
    >
      <g>{uses(pose, parts)}</g>
    </svg>
  )
}
