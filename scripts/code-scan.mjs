// Reads what CodeQL found and fails when there is something. GitHub shows findings on its own page only for
// public repositories or with a paid plan, so they are listed in the summary of the run instead.
import { appendFileSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Looked at by a person and fine. Add one only with its reason. */
const accepted = [
  {
    rule: 'js/incomplete-multi-character-sanitization',
    file: 'src/lib/markdown/to-blocks.ts',
    why: 'The result is plain text. React writes it out as text, so a tag that is left does nothing.',
  },
]
const isAccepted = ({ rule, file }) =>
  accepted.some((one) => one.rule === rule && one.file === file)

const folder = process.argv[2]
const files = readdirSync(folder).filter((name) => name.endsWith('.sarif'))
if (files.length === 0) throw new Error(`No results in ${folder}.`)

const found = files
  .flatMap((name) =>
    JSON.parse(readFileSync(join(folder, name), 'utf8')).runs.flatMap(({ results }) =>
      results.map(({ ruleId, message, locations }) => {
        const { artifactLocation, region } = locations[0].physicalLocation
        return { rule: ruleId, file: artifactLocation.uri, line: region?.startLine ?? 1, message }
      }),
    ),
  )
  .filter((one) => !isAccepted(one))
const lines = found.map(({ rule, file, line, message }) => {
  const words = message.text.replace(/\s+/g, ' ')
  return `- \`${file}:${line}\` ${rule}: ${words}`
})
const summary = found.length ? lines.join('\n') : 'CodeQL found nothing.'
console.warn(summary)
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)
if (found.length) process.exitCode = 1
