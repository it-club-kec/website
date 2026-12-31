/** Addresses that have no page of their own, only pages under them. */
const noPage = /^\/news$|\/(teams|order|topic(\/.+)?)$/

/** The page above this one, or null at the top of the site and of the dashboard. */
export function pageAbove(path: string): string | null {
  if (path === '/' || path === '/dashboard') return null
  let above = path
  do above = above.slice(0, above.lastIndexOf('/'))
  while (noPage.test(above))
  return above || '/'
}
