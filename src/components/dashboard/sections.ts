import { isAdmin } from '@/lib/auth/rights'
import { adminOnly, anyStaff, isAllowed, type Allowed, type Staff } from '@/lib/auth/staff'
import type { IconName } from '../icon-names'
import { type NavLink } from '../layout/nav'

export type Section = NavLink & {
  icon: IconName
  /** Another address that belongs to it. */
  also?: string
  /** Who sees the link. It protects nothing: the page itself asks. */
  shownTo: Allowed
  /** Admins find it inside another page. */
  notForAdmins?: boolean
}

export const sections: Section[] = [
  { label: 'Overview', href: '/dashboard', icon: 'home', shownTo: anyStaff },
  { label: 'Inbox', href: '/dashboard/inbox', icon: 'mail', shownTo: { right: 'inbox' } },
  {
    label: 'Contacts',
    href: '/dashboard/contacts',
    icon: 'contacts',
    shownTo: { right: 'contacts' },
  },
  { label: 'Events', href: '/dashboard/events', icon: 'event', shownTo: { right: 'events' } },
  {
    label: 'Certificates',
    href: '/dashboard/certificates',
    icon: 'workspace-premium',
    shownTo: { right: 'certificates' },
  },
  {
    label: 'Dristi',
    href: '/dashboard/dristi',
    icon: 'trophy',
    shownTo: { right: 'scores' },
  },
  {
    label: 'Guides',
    href: '/dashboard/guides',
    icon: 'menu-book',
    shownTo: { right: ['write', 'publish'] },
  },
  {
    label: 'Blog',
    href: '/dashboard/blog',
    icon: 'article',
    shownTo: { right: ['write', 'publish'] },
  },
  {
    label: 'To review',
    href: '/dashboard/review',
    icon: 'rate-review',
    shownTo: { right: 'publish' },
  },
  { label: 'Team', href: '/dashboard/team', icon: 'group', shownTo: { right: 'pages' } },
  {
    label: 'Pages and links',
    href: '/dashboard/pages',
    icon: 'link',
    shownTo: { right: 'pages' },
  },
  {
    label: 'Media',
    href: '/dashboard/media',
    also: '/dashboard/albums',
    icon: 'photo-camera',
    shownTo: anyStaff,
  },
  {
    label: 'Registrations',
    href: '/dashboard/registrations',
    icon: 'confirmation-number',
    shownTo: { right: 'events' },
    notForAdmins: true,
  },
  {
    label: 'Notices',
    href: '/dashboard/notices',
    icon: 'campaign',
    shownTo: { right: 'pages' },
  },
  {
    label: 'People and roles',
    href: '/dashboard/people',
    icon: 'person-add',
    shownTo: adminOnly,
  },
  { label: 'Settings', href: '/dashboard/settings', icon: 'settings', shownTo: anyStaff },
]

export const sectionsFor = (staff: Staff) =>
  sections.filter(
    ({ shownTo, notForAdmins }) =>
      isAllowed(staff, shownTo) && !(notForAdmins && isAdmin(staff.role)),
  )
