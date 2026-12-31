import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { zip } from './zip'

it('writes a ZIP that another program opens, with Nepali names', async () => {
  const files = [
    { name: 'सीता उदाहरण - WS27-AAAA-AA.pdf', data: Buffer.from('%PDF one') },
    { name: 'people.csv', data: Buffer.alloc(70_000, 'x') },
    { name: 'empty.txt', data: Buffer.alloc(0) },
  ]
  const parts: Buffer[] = []
  for await (const part of zip(
    (async function* () {
      yield* files
    })(),
  )) {
    parts.push(part)
  }
  const folder = mkdtempSync(join(tmpdir(), 'zip-'))
  try {
    const path = join(folder, 'all.zip')
    writeFileSync(path, Buffer.concat(parts))
    const read =
      'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nassert z.testzip() is None\nz.extractall(sys.argv[2])\nprint("\\n".join(z.namelist()))'
    const names = execFileSync('python3', ['-I', '-c', read, path, folder], {
      env: { ...process.env, PYTHONUTF8: '1' },
    }).toString()
    expect(names.trim().split('\n')).toEqual(files.map(({ name }) => name))
    for (const { name, data } of files) expect(readFileSync(join(folder, name))).toEqual(data)
  } finally {
    rmSync(folder, { recursive: true })
  }
})
