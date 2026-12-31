import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, test } from 'vitest'
import { drawnCover } from '@/lib/picture'
import { coverKeys } from './cover-keys'
import { yakPoses } from './yak'
import { yakParts } from './yak-parts'
import { clothesKinds, extras, faces, glassesKinds, hairs } from './yak-style'

const files = (folder: string) =>
  readdirSync(`public/art/${folder}`)
    .map((name) => name.replace(/\.(svg|png)$/, ''))
    .sort()

describe('drawings', () => {
  test('every cover the editor offers has a file, and no file is forgotten', () => {
    expect(files('covers')).toEqual([...coverKeys].sort())
  })

  test('nothing chosen shows the general one', () => {
    expect(coverKeys.map((key) => drawnCover(key).src)).toContain(drawnCover(null).src)
  })

  test('every cover has its picture to share. If not: node scripts/share-pictures.mjs', () => {
    expect(files('share')).toEqual(files('covers'))
  })

  test('every pose of the yak has a file', () => {
    expect(files('yak')).toEqual([...yakPoses, 'portrait'].sort())
  })

  test('every part that a yak is put together from is in its file', () => {
    const has = (file: string, ids: string[]) => {
      const svg = readFileSync(`public/art/yak/${file}.svg`, 'utf8')
      expect(ids.filter((id) => !svg.includes(`id="${id}"`))).toEqual([])
    }
    for (const pose of yakPoses) {
      has(
        pose,
        yakParts(pose).parts.map(({ id }) => id),
      )
    }
    const all = (kind: string, list: readonly { value: string }[]) =>
      list.filter(({ value }) => value !== 'none').map(({ value }) => `${kind}-${value}`)
    has('portrait', [
      ...['head', 'ear-left', 'ear-right'],
      ...[...all('h', hairs), ...all('c', clothesKinds), ...all('face', faces)],
      ...[...all('lashes', faces), ...all('glasses', glassesKinds), ...all('extra', extras)],
      ...all('eyes', faces).filter((id) => id !== 'eyes-grin'),
    ])
  })

  test('no drawing carries scripts, pictures or links to other places', () => {
    for (const folder of ['covers', 'yak']) {
      for (const name of files(folder)) {
        const svg = readFileSync(`public/art/${folder}/${name}.svg`, 'utf8')
        expect(svg, name).not.toMatch(/<script|<image|<foreignObject|href="(?!#)|\son\w+=/i)
        expect(svg.length, name).toBeLessThan(name === 'portrait' ? 105_000 : 22_000)
      }
    }
  })
})
