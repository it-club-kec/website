import type { Route } from 'next'

/** For pages that are not built yet. When one exists, TypeScript refuses this and checks the plain address instead. */
export const soon = <T extends string>(address: T extends Route ? never : T) =>
  address as string as Route

export type NavLink = { label: string; href: Route }

/** Finds the college by its name, so it opens the entry with the photos and the way there. */
export const collegeMap =
  'https://www.google.com/maps/search/?api=1&query=Kathmandu+Engineering+College+Kalimati'

export const pages = {
  home: { label: 'Home', href: '/' },
  about: { label: 'About', href: '/about' },
  team: { label: 'Team', href: '/team' },
  events: { label: 'Events', href: '/events' },
  guides: { label: 'Guides', href: '/guides' },
  blog: { label: 'Blog', href: '/blog' },
  gallery: { label: 'Gallery', href: '/gallery' },
  dristi: { label: 'Dristi', href: '/dristi' },
  leaderboards: { label: 'Leaderboards', href: '/leaderboards' },
  join: { label: 'Join', href: '/join' },
  contact: { label: 'Contact us', href: '/contact' },
  certificates: { label: 'Certificates', href: '/certificates' },
  privacy: { label: 'Privacy', href: '/privacy' },
  search: { label: 'Search', href: '/search' },
  login: { label: 'Log in', href: '/login' },
} satisfies Record<string, NavLink>

/** In the order a new visitor asks: who are they, what is on, what can I learn, who runs it. */
export const headerLinks: NavLink[] = [
  pages.about,
  pages.events,
  pages.dristi,
  pages.guides,
  pages.blog,
  pages.team,
]

export const menuLinks: NavLink[] = [...headerLinks, pages.leaderboards, pages.search]

export const footerGroups: { title: string; links: NavLink[] }[] = [
  { title: 'Club', links: [pages.about, pages.team, pages.join] },
  { title: 'Explore', links: [pages.events, pages.leaderboards, pages.guides, pages.blog] },
  {
    title: 'Contact',
    links: [
      pages.contact,
      { label: 'Location', href: collegeMap as Route },
      pages.certificates,
      pages.privacy,
    ],
  },
]
