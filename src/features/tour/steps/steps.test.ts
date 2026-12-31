import { globSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { sections, sectionsFor } from '@/components/dashboard/sections'
import { everyRight, type Right, type Role } from '@/lib/auth/rights'
import type { Staff } from '@/lib/auth/staff'
import type { Step } from '../step'
import { albumSteps } from './albums'
import { notTold, parts, stepsAround } from './around'
import { certificateSteps } from './certificates'
import { contactSteps } from './contacts'
import { eventSteps } from './events'
import { peopleSteps } from './people'
import { writingSteps } from './writing'

const staff = (role: Role, rights: readonly Right[]) => ({ role, rights }) as Staff
const around = (role: Role, rights: readonly Right[]) =>
  stepsAround(sectionsFor(staff(role, rights)))
/** Without the first step, about the menu itself, and the last two. */
const told = (role: Role, rights: readonly Right[]) =>
  around(role, rights)
    .slice(1, -2)
    .map(({ at }) => [at].flat().map((address) => address.replace('/dashboard/', '')))

describe('the first tour', () => {
  it.each<[Right, string[][]]>([
    ['write', [['guides', 'blog'], ['media']]],
    ['publish', [['guides', 'blog', 'review'], ['media']]],
    ['events', [['events'], ['media'], ['registrations']]],
    ['scores', [['dristi'], ['media']]],
    ['pages', [['team', 'pages', 'media', 'notices']]],
    ['inbox', [['inbox'], ['media']]],
    ['certificates', [['certificates'], ['media']]],
    ['contacts', [['contacts'], ['media']]],
  ])('with the right "%s" alone tells only about its sections', (right, expected) => {
    expect(told('maintainer', [right])).toEqual(expected)
  })

  it('without any right tells about the pictures only', () => {
    expect(told('writer', [])).toEqual([['media']])
  })

  it('with every right stays at 8 steps on a screen', () => {
    expect(told('admin', everyRight)).toEqual([
      ['inbox', 'contacts'],
      ['events', 'certificates', 'dristi'],
      ['guides', 'blog', 'review'],
      ['team', 'pages', 'media', 'notices'],
      ['people'],
    ])
    for (const role of ['maintainer', 'admin', 'super_admin'] as const) {
      expect(around(role, everyRight).length).toBeLessThanOrEqual(8)
    }
  })

  it('has a sentence for each section of the menu, and for nothing else', () => {
    const known = [...notTold, ...parts.flatMap(({ sections }) => Object.keys(sections))]
    expect(known.sort()).toEqual(sections.map(({ href }) => String(href)).sort())
  })
})

const pageTours: (readonly Step[])[] = [
  albumSteps,
  ...[certificateSteps, contactSteps, eventSteps, peopleSteps, writingSteps].flatMap((area) =>
    Object.values(area),
  ),
]

describe('every step', () => {
  const all = [...pageTours.flat(), ...stepsAround(sections)]
  const named = new Set(all.flatMap(({ at }) => at))
  const components = globSync('src/**/*.tsx').filter((file) => !file.endsWith('.test.tsx'))
  const marks = new Set(
    components.flatMap((file) =>
      [...readFileSync(file, 'utf8').matchAll(/data-tour=(?:"|\{[^}]*')([\w-]+)['"]/g)].map(
        ([, name]) => name,
      ),
    ),
  )
  const inMenu = new Set(sections.map(({ href }) => String(href)))

  it('points at something that exists', () => {
    expect([...named].filter((name) => !marks.has(name) && !inMenu.has(name))).toEqual([])
  })

  it('is needed by the marks on the pages', () => {
    expect([...marks].filter((name) => !named.has(name!))).toEqual([])
  })

  it('is short, and a tour has at most five', () => {
    for (const tour of pageTours) expect(tour.length).toBeLessThanOrEqual(5)
    for (const { title, text } of all) {
      const words = typeof text === 'string' ? [text] : text.map(({ text }) => text)
      for (const one of [title, ...words]) {
        expect(one.length).toBeLessThanOrEqual(170)
        expect(one).not.toMatch(/[–—]|driver/i)
      }
    }
  })
})
