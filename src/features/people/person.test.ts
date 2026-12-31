import { plainYak } from '@/components/art/yak-style'
import { expect, test } from 'vitest'
import { byGroup, type Member } from './person'

const member = (name: string, group: string): Member => ({
  id: 1,
  name,
  group,
  title: 'Member',
  quote: null,
  yak: plainYak,
  photo: null,
  links: { github: null, linkedin: null, email: null },
})

test('groups keep the order of their first member', () => {
  const groups = byGroup([member('A', 'Lead'), member('B', 'Build'), member('C', 'Lead')])
  expect(groups.map(({ group, members }) => [group, members.map(({ name }) => name)])).toEqual([
    ['Lead', ['A', 'C']],
    ['Build', ['B']],
  ])
  expect(byGroup([])).toEqual([])
})
