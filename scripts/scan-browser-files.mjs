// Fails when a private setting, or its name, ended up in files the browser downloads.
import { globSync, readFileSync } from 'node:fs'
import { loadEnvFile } from 'node:process'

try {
  loadEnvFile('.env.local')
} catch {
  // On GitHub the settings come from the workflow.
}
const names = readFileSync('.env.example', 'utf8')
  .split('\n')
  .map((line) => /^([A-Z_]+)=/.exec(line)?.[1])
  .filter((name) => name && !name.startsWith('NEXT_PUBLIC_') && name !== 'EMAIL_PROVIDER')

const files = globSync('.next/static/**/*.{js,css,map}')
if (files.length === 0) throw new Error('Nothing to scan. Run the build first.')

const leaks = []
for (const file of files) {
  const text = readFileSync(file, 'utf8')
  for (const name of names) {
    const value = process.env[name]
    if (text.includes(name) || (value && value.length > 7 && text.includes(value))) {
      leaks.push(`${name} in ${file}`)
    }
  }
}
if (leaks.length > 0) {
  console.error(`Private settings reached the browser:\n${leaks.join('\n')}`)
  process.exit(1)
}
console.warn(`Browser files are clean (${files.length} files, ${names.length} names).`)
