import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { levels, themes } from '@/features/posts/draft'
import { aiTools } from '@/lib/ai/tools'
import { everyRight, roleNames, roleRights, type Role } from '@/lib/auth/rights'

const file = (name: string) =>
  readFileSync(`skills/kec-it-club-dashboard/${name}`, 'utf8').replaceAll('\r', '')
const rows = (text: string) =>
  text
    .split('\n')
    .filter((line) => line.startsWith('| '))
    .map((line) =>
      line
        .split('|')
        .slice(1, -1)
        .map((cell) => cell.trim()),
    )
const names = (cell: string) => [...cell.matchAll(/`([a-z_-]+)`/g)].map(([, name]) => name!)
const rightsOf = ({ right }: (typeof aiTools)[number]) => (right ? [right].flat() : [])

const skill = file('SKILL.md')
const tools = file('references/tools.md')

test('the skill has a name and a description that Claude accepts', () => {
  const [, name, description] = /^---\nname: (.+)\ndescription: (.+)\n---\n/.exec(skill)!
  expect(name).toBe('kec-it-club-dashboard')
  expect(description!.length).toBeLessThanOrEqual(1024)
  expect(description).not.toMatch(/: |[<>]/)
})

test('the skill knows every tool, its right and its input', () => {
  const told = rows(tools).filter(([first]) => /^`[a-z_]+`$/.test(first!))
  expect(told.map(([name]) => names(name!)[0]).sort()).toEqual(
    aiTools.map(({ name }) => name).sort(),
  )
  for (const row of told) {
    const tool = aiTools.find(({ name }) => name === names(row[0]!)[0])!
    if (row.length === 4) expect(names(row[1]!), tool.name).toEqual(rightsOf(tool))
    else expect(rightsOf(tool), tool.name).toEqual([])
    const input = Object.keys((tool.input as unknown as { shape: object }).shape)
    const written = row.at(-2)!.replaceAll('?', '')
    // "Only what changes" stands for the fields of a text.
    if (tool.name !== 'post_change') {
      for (const field of input) expect(names(written), tool.name).toContain(field)
    }
  }
})

test('the table of rights in the skill opens exactly the tools of each right', () => {
  const table = rows(skill).filter(([first]) =>
    ['none needed', ...everyRight.map((right) => `\`${right}\``)].includes(first!),
  )
  expect(table).toHaveLength(everyRight.length + 1)
  const all = aiTools.map(({ name }) => name)
  for (const [first, reads, prepares] of table) {
    const right = names(first!)[0]
    if (right === 'inbox' || right === 'contacts') continue
    const mine = (kind: 'read' | 'free') =>
      aiTools
        .filter((tool) => tool.kind === kind)
        .filter((tool) => (right ? rightsOf(tool).some((one) => one === right) : !tool.right))
        .map(({ name }) => name)
        .sort()
    const told = (cell: string) =>
      names(cell)
        .filter((name) => all.includes(name))
        .sort()
    expect(told(reads!), first).toEqual(mine('read'))
    expect(told(prepares!), first).toEqual(mine('free'))
  }
})

test('the skill gives each role the rights that it has', () => {
  const [head, , ...people] = rows(file('references/roles.md'))
  expect(head!.slice(1)).toEqual([...everyRight])
  for (const role of Object.keys(roleNames) as Role[]) {
    const row = people.find(([name]) => name === roleNames[role])!
    const told = everyRight.filter((_, n) => row[n + 1] === 'yes')
    expect(told, role).toEqual([...roleRights[role]])
  }
})

test('the skill lists the themes and levels that a text can have', () => {
  for (const word of [...themes.guide, ...themes.article, ...levels]) {
    expect(tools).toContain(`\`${word}\``)
  }
})
