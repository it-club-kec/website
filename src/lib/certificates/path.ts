/** One line or curve, in points, with y going down like on a screen. */
export type Step =
  | ['M' | 'L', number, number]
  | ['Q', number, number, number, number]
  | ['C', number, number, number, number, number, number]
  | ['Z']
export type Path = Step[]

/** `turn` is a quarter in degrees around the point 0, 0 before it moves to x, y. */
export function placed(path: Path, x: number, y: number, scale = 1, turn = 0): Path {
  const cos = Math.cos((turn * Math.PI) / 180) * scale
  const sin = Math.sin((turn * Math.PI) / 180) * scale
  return path.map(([kind, ...values]) => {
    const moved = values.map((_, at) => {
      const [px = 0, py = 0] = at % 2 ? [values[at - 1], values[at]] : [values[at], values[at + 1]]
      return at % 2 ? y + px * sin + py * cos : x + px * cos - py * sin
    })
    return [kind, ...moved] as Step
  })
}

export const box = (x: number, y: number, width: number, height: number): Path => [
  ['M', x, y],
  ['L', x + width, y],
  ['L', x + width, y + height],
  ['L', x, y + height],
  ['Z'],
]

export const polygon = (...points: [number, number][]): Path => [
  ...points.map(([x, y], at): Step => [at ? 'L' : 'M', x, y]),
  ['Z'],
]

/** Reads the drawings Figma gives: only M, L, H, V, C, Q and Z with whole addresses. */
export function readPath(text: string): Path {
  const steps: Path = []
  let x = 0
  let y = 0
  for (const [, kind = '', rest = ''] of text.matchAll(/([A-Z])([^A-Z]*)/g)) {
    const values = rest.match(/-?[\d.]+/g)?.map(Number) ?? []
    if (kind === 'H') steps.push(['L', (x = values[0] ?? 0), y])
    else if (kind === 'V') steps.push(['L', x, (y = values[0] ?? 0)])
    else {
      steps.push([kind, ...values] as Step)
      ;[x, y] = values.length ? [values.at(-2) ?? 0, values.at(-1) ?? 0] : [x, y]
    }
  }
  return steps
}

export const round = (value: number) => String(Math.round(value * 100) / 100)

export const svgPath = (path: Path) =>
  path.map(([kind, ...values]) => kind + values.map(round).join(' ')).join('')
