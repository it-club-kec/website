/**
 * Emails show no SVG, so these icons of the site are also small pictures. After a change here run
 * `node scripts/email-icons.mjs`.
 */
export const emailIcons = [
  'article',
  'calendar-month',
  'campaign',
  'chat',
  'check',
  'check-circle',
  'close',
  'confirmation-number',
  'contacts',
  'download',
  'edit',
  'event',
  'favorite',
  'group',
  'handshake',
  'image',
  'info',
  'language',
  'lightbulb',
  'location-on',
  'lock',
  'login',
  'logout',
  'mail',
  'menu-book',
  'notifications',
  'person',
  'person-add',
  'qr-code-2',
  'rate-review',
  'schedule',
  'security',
  'star',
  'visibility',
  'warning',
  'workspace-premium',
] as const
export type EmailIcon = (typeof emailIcons)[number]

/** `tile` is dark on the green of the club, `ink` is for green ground, `quiet` can be seen on light and on dark. */
export const iconLooks = ['tile', 'ink', 'quiet'] as const
