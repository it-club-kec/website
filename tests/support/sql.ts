import { execFileSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'

/** The container of the local Supabase. `TEST_DB` is for one beside it, with the address and keys to match. */
export const database = process.env.TEST_DB ?? 'supabase_db_itclub-website'

export const tag = () => randomBytes(5).toString('hex')

export function onlyHere(url = '') {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
    throw new Error('These tests change data, so they only run against a local Supabase.')
  }
}

/** Only for made-up rows in the local database. */
export function sql(query: string) {
  // On GitHub there is no database. Only the clean-up of a file still asks, and nothing was made there.
  if (process.env.SUPABASE_REPLAY) return ''
  const command = ['exec', '-i', database, 'psql', '-U', 'postgres', '-Atqc', query]
  return execFileSync('docker', command).toString().trim()
}

/** `sql` starts a program each time. For hundreds of questions this one stays open, and answers in order. */
export function openSql() {
  const command = ['exec', '-i', database, 'psql', '-U', 'postgres', '-Atq']
  const session = spawn('docker', [...command, '-v', 'ON_ERROR_STOP=1'], {
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const waiting: { done: (answer: string) => void; failed: (error: Error) => void }[] = []
  const end = `end-${tag()}`
  let text = ''
  session.stdout.on('data', (part: Buffer) => {
    text += part.toString()
    for (let at = text.indexOf(`${end}\n`); at >= 0; at = text.indexOf(`${end}\n`)) {
      waiting.shift()?.done(text.slice(0, at).trim())
      text = text.slice(at + end.length + 1)
    }
  })
  session.on('close', () => {
    for (const { failed } of waiting.splice(0)) failed(new Error('The database said no.'))
  })
  return {
    ask: (query: string) =>
      new Promise<string>((done, failed) => {
        waiting.push({ done, failed })
        session.stdin.write(`${query};\n\\echo ${end}\n`)
      }),
    close: () => void session.stdin.end(),
  }
}
