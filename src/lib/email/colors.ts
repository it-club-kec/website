import variables from '@/styles/figma-variables.json'

const { primitives, theme } = variables
type Token = keyof typeof theme.values

/**
 * Email programs do not know CSS variables, so an email needs the real values. They come from the
 * Figma export that also makes tokens.css. Change a color there, never here.
 */
const color = (token: Token, column: 0 | 1) => primitive(theme.values[token][column]?.slice(1, -1))
function primitive(wanted?: string) {
  const found = Object.entries(primitives.values).find(([name]) => name === wanted)?.[1][0]
  if (!found) throw new Error(`No color ${wanted}`)
  return found
}

const palette = (column: 0 | 1) => ({
  canvas: color('bg/subtle', column),
  card: color('bg/surface', column),
  line: color('border/default', column),
  edge: color('border/control', column),
  text: color('fg/default', column),
  muted: color('fg/muted', column),
  brand: color('bg/brand', column),
  onBrand: color('fg/on-brand', column),
  button: color('action/primary-bg', column),
  onButton: color('action/primary-fg', column),
})

export type Palette = ReturnType<typeof palette>
export const light = palette(0)
export const dark = palette(1)
/** A certificate is paper. It stays white in the dark too. */
export const paper = light.card
/** Inboxes change colors in the dark, but no pictures. So the gray icons need one color for both. */
export const quietInk = primitive('neutral/500')
