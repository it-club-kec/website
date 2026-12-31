import variables from '@/styles/figma-variables.json'

const { values } = variables.primitives
const primitive = (name: keyof typeof values) => {
  const [value] = values[name]
  if (!value) throw new Error(`no_color ${name}`)
  return value
}

/** A certificate is paper, so it uses the colors themselves and never a theme. */
export const paint = {
  white: primitive('neutral/0'),
  ink: primitive('neutral/900'),
  soft: primitive('neutral/700'),
  volt: primitive('volt/400'),
  ember: primitive('ember/500'),
}

const parts = (color: string) => [1, 3, 5].map((at) => parseInt(color.slice(at, at + 2), 16))
export const rgb = (color: string) => parts(color).map((part) => part / 255)

/** What a see-through color looks like on another one. A PDF without see-through parts prints anywhere. */
export function mixed(top: string, below: string, share: number) {
  const under = parts(below)
  const both = parts(top).map((part, at) =>
    Math.round(part * share + (under[at] ?? 0) * (1 - share)),
  )
  return `#${both.map((part) => part.toString(16).padStart(2, '0')).join('')}`
}
