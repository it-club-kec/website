'use client'

import { RadioGroup } from '@/components/choice'
import { placeName, type Right, type Role, type WriterFrom } from '@/lib/auth/rights'
import type { StaffPerson } from './people'

/** Who is looking at the page. */
export type Viewer = { userId: string; role: Role; rights: readonly Right[] }

/** A role, and for a writer also where from. */
export type Place = { role: Role; writerFrom?: WriterFrom }

const choices: (Place & { value: string; description: string })[] = [
  {
    value: 'community_writer',
    role: 'writer',
    writerFrom: 'community',
    description: 'Writes, a lead writer approves it',
  },
  {
    value: 'club_writer',
    role: 'writer',
    writerFrom: 'club',
    description: 'Writes for the club, needs approval',
  },
  {
    value: 'lead_writer',
    role: 'lead_writer',
    description: 'Checks and publishes guides and articles',
  },
  { value: 'maintainer', role: 'maintainer', description: 'Events, check-in and Dristi scores' },
  { value: 'admin', role: 'admin', description: 'Everything, except other admins' },
  {
    value: 'super_admin',
    role: 'super_admin',
    description: 'Everything. The club always keeps one.',
  },
]

export const placeOf = (value: string): Place => {
  const { role, writerFrom } = choices.find((choice) => choice.value === value)!
  return { role, writerFrom }
}
export const choiceOf = ({ role, writerFrom }: Pick<StaffPerson, 'role' | 'writerFrom'>) =>
  role && role !== 'writer' ? role : `${writerFrom ?? 'community'}_writer`

/** The six kinds of people. A new person cannot start as super admin. */
export function RoleChoice({
  label = 'Role',
  viewer,
  isNew = false,
  value,
  onChange,
  defaultValue,
}: {
  label?: string
  viewer: Viewer
  isNew?: boolean
  value?: string
  onChange?: (value: string) => void
  defaultValue?: string
}) {
  const mayChoose = ({ role }: Place) =>
    viewer.role === 'super_admin' || (role !== 'admin' && role !== 'super_admin')
  const shown = isNew
    ? choices.filter((choice) => mayChoose(choice) && choice.role !== 'super_admin')
    : choices
  return (
    <RadioGroup
      look="cards"
      label={label}
      name="role"
      hint={shown.every(mayChoose) ? undefined : 'Only a super admin can make somebody an admin.'}
      options={shown.map((choice) => ({
        value: choice.value,
        label: placeName(choice),
        description: choice.description,
        disabled: !mayChoose(choice),
      }))}
      value={value}
      onChange={onChange}
      defaultValue={defaultValue}
      required
    />
  )
}
