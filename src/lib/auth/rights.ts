/** The table is in docs/PRD.md. The same one is in the database (`private.role_rights`), and a test compares them. */
export const everyRight = [
  'write',
  'publish',
  'events',
  'scores',
  'pages',
  'inbox',
  'certificates',
  'contacts',
] as const
export type Right = (typeof everyRight)[number]
export type Role = 'writer' | 'lead_writer' | 'maintainer' | 'admin' | 'super_admin'
export type WriterFrom = 'club' | 'community'

export const roleNames: Record<Role, string> = {
  writer: 'Writer',
  lead_writer: 'Lead writer',
  maintainer: 'Maintainer',
  admin: 'Admin',
  super_admin: 'Super admin',
}

export const placeName = ({ role, writerFrom }: { role: Role; writerFrom?: WriterFrom | null }) => {
  if (role !== 'writer') return roleNames[role]
  return writerFrom === 'community' ? 'Community writer' : 'Club writer'
}

export const roleRights: Record<Role, readonly Right[]> = {
  writer: ['write'],
  lead_writer: ['write', 'publish'],
  maintainer: ['events', 'scores'],
  admin: everyRight,
  super_admin: everyRight,
}

/** Everything else shows personal data. Whoever has one of the others needs the second login step. */
const passwordIsEnough: readonly Right[] = ['write', 'publish', 'pages']

export const isAdmin = (role: Role | null) => role === 'admin' || role === 'super_admin'
export const mustHaveApp = (role: Role | null, rights: readonly Right[]) =>
  isAdmin(role) || rights.some((right) => !passwordIsEnough.includes(right))

/** Somebody ticked or unticked single rights. */
export const hasOwnRights = (role: Role, rights: readonly Right[]) =>
  roleRights[role].length !== rights.length ||
  rights.some((right) => !roleRights[role].includes(right))

/** Who can reset a lost second step. */
export const helperOf = (role: Role | null) => {
  if (role === 'super_admin') return 'another super admin'
  return role === 'admin' ? 'a super admin' : 'an admin'
}
