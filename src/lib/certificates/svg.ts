import type { Shape } from './designs'
import type { Drawing } from './draw'
import { svgPath } from './path'

export type Flat = {
  d: string
  fill?: string
  stroke?: string
  strokeWidth?: number
  opacity?: number
}

export const flatShape = ({ path, fill, line, opacity }: Shape): Flat => ({
  d: svgPath(path),
  fill: fill ?? 'none',
  ...(line && { stroke: line.color, strokeWidth: line.width }),
  ...(opacity !== undefined && { opacity }),
})

/** The same shapes as in the PDF, for the picture in the dashboard. */
export const flatDrawing = ({ shapes, lines, over }: Drawing): Flat[] => [
  ...shapes.map(flatShape),
  ...lines.map(({ path, fill }) => flatShape({ path, fill })),
  ...over.map(flatShape),
]
