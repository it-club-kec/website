import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const files = globSync('src/**/*.{ts,tsx}').filter(
  (file) => !/\.(test|integration)\.tsx?$/.test(file),
)
const having = (pattern: RegExp, allowed: string[] = []) =>
  files.filter((file) => !allowed.includes(file) && pattern.test(readFileSync(file, 'utf8')))

describe('source rules', () => {
  it('takes colors from tokens, not raw values', () => {
    expect(having(/#[0-9a-f]{6}\b/i, ['src/components/theme/theme-script.ts'])).toEqual([])
  })

  it('creates the client that skips every policy in one file only', () => {
    expect(having(/SUPABASE_SECRET_KEY/, ['src/lib/env.ts', 'src/lib/db/admin.ts'])).toEqual([])
  })

  it('uses that client only in the places listed in docs/SECURITY.md', () => {
    const allowed = /^src\/(app\/api\/|lib\/(db|jobs|email|storage)\/|lib\/(action|limits)\.ts$)/
    expect(having(/from '.*db\/admin'/).filter((file) => !allowed.test(file))).toEqual([])
  })

  it('refuses unknown fields in everything people send', () => {
    // A signed message from GitHub has hundreds of fields. We take five and drop the rest.
    // Each AI tool registers with other fields. We take two.
    const allowed = [
      'src/lib/env.ts',
      'src/app/api/webhooks/github/route.ts',
      'src/lib/ai/register.ts',
      // The answers of GitHub, not something people send.
      'src/lib/jobs/github.ts',
    ]
    expect(having(/\bz\.(object|looseObject)\(/, allowed)).toEqual([])
  })

  it('checks for a person in every form of a public action', () => {
    const text = new Map(files.map((file) => [file, readFileSync(file, 'utf8')]))
    const actions = [...text.values()].flatMap((words) =>
      [...words.matchAll(/^export const (\w+) = publicAction\((.*?)^\}\)/gms)]
        .filter(([, , options = '']) => !options.includes('askHuman: false'))
        .map(([, name]) => name),
    )
    expect(actions).toContain('leaveJoiningList')
    const unchecked = actions.filter((name) => {
      const used = new RegExp(`^import \\{[^}]*\\b${name}\\b[^}]*\\} from '.*actions'`, 'm')
      const forms = [...text.values()].filter((words) => used.test(words))
      return !forms.length || forms.some((words) => !words.includes('<HumanCheck />'))
    })
    expect(unchecked).toEqual([])
  })

  it('asks for a role on every dashboard page', () => {
    const pages = files.filter((file) => /\(dashboard\)\/dashboard\/.*page\.tsx$/.test(file))
    expect(pages.length).toBeGreaterThan(1)
    expect(
      pages.filter((file) => !/^export default staffPage[<(]/m.test(readFileSync(file, 'utf8'))),
    ).toEqual([])
  })

  it('clears the cache through clearCache, which also catches pages that were being built', () => {
    expect(having(/\bupdateTag\b/, ['src/lib/cache.ts'])).toEqual([])
  })

  it('puts raw HTML only where no person can type, and in facts without any "<"', () => {
    const allowed = ['src/app/root-document.tsx', 'src/app/json-ld.tsx']
    expect(having(/dangerouslySetInnerHTML/, allowed)).toEqual([])
  })
})
