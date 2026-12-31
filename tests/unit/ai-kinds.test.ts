import { globSync, readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { kinds } from '@/lib/ai/kinds'

const words = globSync('src/**/*.{ts,tsx}')
  .filter((file) => file !== 'src/lib/action.ts' && !file.endsWith('.test.ts'))
  .map((file) => readFileSync(file, 'utf8'))
  .join('\n')
const names = [...words.matchAll(/\bstaffAction\(\{\s*name: '([^']+)'/g)].map(([, name]) => name)

test('every action of the dashboard says what an AI may do with it', () => {
  expect(names.length).toBeGreaterThan(100)
  // One that is written in another way would be missed here.
  expect(names).toHaveLength([...words.matchAll(/\bstaffAction(<[^(]*>)?\(/g)].length)
  expect(Object.keys(kinds).sort()).toEqual(names.sort())
})

test('no tool exists for signatures, approving, accounts, flags, switches and lists of people', () => {
  const never =
    /^(account|ai|signatures|staff)\.|^certificates\.(accept|approve|open_files)$|\.(download|switch|set_flag|new_code)$|^(certificates|contacts|joining|message)\.find/
  const open = Object.entries(kinds).filter(([name, kind]) => never.test(name) && kind !== 'person')
  expect(open).toEqual([])
})
