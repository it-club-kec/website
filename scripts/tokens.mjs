// Turns the variables exported from Figma into src/styles/tokens.css.
// `node scripts/tokens.mjs --check` fails when the two no longer match.
import { readFileSync, writeFileSync } from 'node:fs'

const source = new URL('../src/styles/figma-variables.json', import.meta.url)
const target = new URL('../src/styles/tokens.css', import.meta.url)
const { primitives, theme, canvas, shape } = JSON.parse(readFileSync(source, 'utf8'))

const property = (name) => `--kec-${name.replaceAll('/', '-').replaceAll(' ', '-')}`
const rem = (px) => `${Number(px) / 16}rem`

function value(name, raw) {
  const alias = /^\{(.+)\}$/.exec(raw)
  if (alias) return `var(${property(alias[1])})`
  if (raw.startsWith('#')) return raw
  if (name === 'radius/full') return '999px'
  return name.startsWith('stroke/') ? `${raw}px` : rem(raw)
}

function block(selector, { modes, values }, mode, indent = '', keep = () => true) {
  const column = modes.indexOf(mode)
  const lines = Object.entries(values)
    .filter(([name]) => keep(name))
    .map(([name, raw]) => `${indent}  ${property(name)}: ${value(name, raw[column])};`)
  return `${indent}${selector} {\n${lines.join('\n')}\n${indent}}`
}

const isColor = (name) => !name.startsWith('theme/')
const isSize = (name) => !['layout/width', 'layout/columns'].includes(name)

const css = [
  '/* Made by scripts/tokens.mjs from figma-variables.json. Do not edit by hand. */',
  block(':root', primitives, 'value'),
  block(':root', shape, 'value'),
  block(":root,\n[data-theme='light']", theme, 'light', '', isColor),
  `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-theme])', theme, 'dark', '  ', isColor)}\n}`,
  block("[data-theme='dark']", theme, 'dark', '', isColor),
  block(':root', canvas, 'mobile', '', isSize),
  `@media (width >= 48rem) {\n${block(':root', canvas, 'tablet', '  ', isSize)}\n}`,
  `@media (width >= 75rem) {\n${block(':root', canvas, 'web', '  ', isSize)}\n}`,
].join('\n\n')

if (process.argv.includes('--check')) {
  if (readFileSync(target, 'utf8') !== `${css}\n`) {
    console.error('tokens.css does not match Figma. Run: pnpm tokens')
    process.exit(1)
  }
} else {
  writeFileSync(target, `${css}\n`)
}
