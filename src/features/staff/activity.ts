import type { IconName } from '@/components/icon-names'
import { aiChoices } from '@/features/site/setting-words'
import { clientName } from '@/lib/ai/clients'
import { roleNames, type Right, type Role, type WriterFrom } from '@/lib/auth/rights'
import type { Account } from '@/lib/auth/staff'
import type { Database } from '@/lib/db/types'

type Row = Database['public']['Functions']['activity_list']['Returns'][number]
/** The generated types do not know which columns can be empty. */
export type ActivityRow = Omit<
  Row,
  'actor' | 'actor_name' | 'table_name' | 'row_id' | 'fields' | 'title'
> & {
  actor: string | null
  actor_name: string | null
  table_name: string | null
  row_id: string | null
  fields: string[] | null
  /** The name of the thing today. Nothing for what is deleted for good, and for people from outside. */
  title: string | null
}

type Words = [string, IconName]

const things: Record<string, Words> = {
  staff_accounts: ['an account', 'person-add'],
  media: ['a picture', 'image'],
  people: ['a person of the team', 'group'],
  person_photos: ['the photo of a person of the team', 'photo-camera'],
  team_look: ['how the photos of the team look', 'photo-camera'],
  club_years: ['a club year', 'group'],
  year_members: ['the team of a year', 'group'],
  events: ['an event', 'event'],
  event_schedule: ['the schedule of an event', 'event'],
  albums: ['an album', 'image'],
  photos: ['a photo in an album', 'image'],
  posts: ['a guide or article', 'edit'],
  pages: ['a page', 'edit'],
  notices: ['a notice', 'campaign'],
  home_strip: ['the strip on Home', 'edit'],
  site_settings: ['the settings of the website', 'settings'],
  redirects: ['an old address', 'link'],
  registrations: ['a registration', 'confirmation-number'],
  check_ins: ['a check-in', 'confirmation-number'],
  join_requests: ['a request to join', 'mail'],
  messages: ['a message', 'mail'],
  teams: ['a team', 'trophy'],
  team_members: ['the people of a team', 'trophy'],
  festival_events: ['the plan of a festival', 'trophy'],
  challenges: ['a challenge', 'trophy'],
  dristi_next: ['the words for the next Dristi', 'trophy'],
  festival_settings: ['the edition or the countdown', 'trophy'],
  challenge_hints: ['a hint', 'trophy'],
  score_entries: ['a score', 'trophy'],
  matches: ['a match', 'trophy'],
  repositories: ['a repository', 'trophy'],
  certificate_batches: ['a group of certificates', 'workspace-premium'],
  certificates: ['a certificate', 'workspace-premium'],
}
const verbs: Record<string, string> = { insert: 'added', update: 'changed', delete: 'deleted' }

const named: Record<string, Words> = {
  password_changed: ['changed their own password', 'lock'],
  email_changed: ['changed their own email', 'mail'],
  app_added: ['set up an authenticator app', 'lock'],
  app_removed: ['removed their authenticator app', 'lock'],
  logged_out_everywhere: ['logged out everywhere', 'logout'],
  ai_connected: ['connected', 'smart-toy'],
  ai_disconnected: ['disconnected', 'smart-toy'],
  ai_key_twice: ['has a key that was used twice, so we disconnected', 'warning'],
  ai_tool: ['worked with', 'smart-toy'],
  feedback_asked: ['asked the people of an event how it was', 'campaign'],
  home_photos_set: ['chose the photos in “Life in the club” on Home', 'image'],
  photos_added: ['added photos to an album', 'image'],
  photo_taken_down: ['took down a photo', 'image'],
  event_sheet_set: ['set the answers sheet of an event', 'event'],
  event_tell_change: ['told people about a change of an event', 'campaign'],
  event_cancel: ['cancelled an event', 'event'],
  gmail_send_rest: ['sent waiting emails from the club’s mailbox', 'mail'],
  event_write: ['wrote an email to the people of an event', 'mail'],
  person_added: ['added a person to an event', 'confirmation-number'],
  waiting_list_download: ['downloaded the emails that wait for joining', 'download'],
  people_download: ['downloaded the list of people of an event', 'download'],
  challenge_flag_set: ['set the flag of a challenge', 'trophy'],
  team_code_set: ['made a new code for a team', 'trophy'],
  contact_added: ['added a person to the contact list', 'contacts'],
  contact_changed: ['changed a person on the contact list', 'contacts'],
  contact_deleted: ['deleted a person from the contact list', 'contacts'],
  contacts_import: ['imported people to the contact list', 'upload'],
  contacts_download: ['downloaded the contact list', 'download'],
  contacts_invite: ['invited the contact list to an event', 'campaign'],
  signature_added: ['added a signature', 'workspace-premium'],
  signature_removed: ['removed a signature', 'workspace-premium'],
  signatures_approved: ['approved certificates', 'workspace-premium'],
  certificates_added: ['added names to a group of certificates', 'workspace-premium'],
  certificates_send: ['sent the certificates of a group', 'mail'],
  certificates_stop: ['stopped the emails with certificates', 'mail'],
  certificate_download: ['downloaded a certificate', 'download'],
  certificates_download: ['downloaded the certificates of a group', 'download'],
  signature_replaced: ['replaced a signature', 'workspace-premium'],
}

/** The filters of the page. Tables and named actions that no filter has show only under All. */
export const areas = {
  website: {
    label: 'Website',
    tables: [
      ...['posts', 'pages', 'media', 'albums', 'photos', 'people', 'club_years', 'year_members'],
      ...['notices', 'home_strip', 'site_settings', 'redirects', 'person_photos', 'team_look'],
    ],
    actions: ['photos_added', 'photo_taken_down', 'home_photos_set'],
  },
  events: {
    label: 'Events',
    tables: [
      ...['events', 'event_schedule', 'registrations', 'check_ins', 'teams', 'team_members'],
      ...['festival_events', 'challenges', 'challenge_hints', 'score_entries', 'matches'],
      'repositories',
    ],
    actions: [
      ...[
        'feedback_asked',
        'event_sheet_set',
        'event_tell_change',
        'event_cancel',
        'gmail_send_rest',
        'event_write',
        'person_added',
        'people_download',
      ],
      ...['challenge_flag_set', 'team_code_set'],
    ],
  },
  inbox: {
    label: 'Inbox',
    tables: ['join_requests', 'messages'],
    actions: ['waiting_list_download'],
  },
  contacts: {
    label: 'Contact list',
    tables: [],
    actions: [
      ...['contact_added', 'contact_changed', 'contact_deleted', 'contacts_import'],
      ...['contacts_download', 'contacts_invite'],
    ],
  },
  certificates: {
    label: 'Certificates',
    tables: ['certificate_batches', 'certificates'],
    actions: [
      ...['signature_added', 'signature_replaced', 'signature_removed'],
      ...['signatures_approved', 'certificates_added'],
      ...[
        'certificates_send',
        'certificates_stop',
        'certificates_download',
        'certificate_download',
      ],
    ],
  },
  accounts: {
    label: 'Accounts',
    tables: ['staff_accounts'],
    actions: [
      ...['password_changed', 'email_changed', 'app_added', 'app_removed'],
      ...['logged_out_everywhere', 'second_step_reset'],
      ...['ai_for', 'ai_connected', 'ai_disconnected', 'ai_key_twice', 'ai_tool'],
    ],
  },
} as const satisfies Record<string, { label: string; tables: string[]; actions: string[] }>
export type Area = keyof typeof areas

/** What a change did, in the words of the club. Null when it was an ordinary change. */
function deed({ table_name, details }: ActivityRow): string | null {
  const { trash, state, was } = (details ?? {}) as { trash?: boolean; state?: string; was?: string }
  if (trash !== undefined) return trash ? 'deleted' : 'brought back'
  if (table_name === 'join_requests' && (state === 'accepted' || state === 'declined')) return state
  if (table_name === 'messages') return state === 'answered' ? 'answered' : null
  if (state === 'published') return 'published'
  if (state === 'in_review') return 'sent to review'
  return state === 'draft' && was === 'published' ? 'took off the site' : null
}

export const rightNames: Record<Right, string> = {
  write: 'writing',
  publish: 'publishing',
  events: 'events',
  scores: 'scores',
  pages: 'pages and team',
  inbox: 'inbox',
  certificates: 'certificates',
  contacts: 'contact list',
}

type AccountChange = {
  role: Role | null
  status: Account['status']
  was: Account['status']
  writer_from?: WriterFrom
  /** Rights that were ticked or unticked. With a new role, compared to what that role brings. */
  plus?: Right[]
  minus?: Right[]
}

const listed = (words: string, rights: Right[] = []) =>
  rights.length > 0 && `${words}: ${rights.map((right) => rightNames[right]).join(', ')}`

function accountChange({ role, status, was, writer_from }: AccountChange, name: string) {
  if (status === 'disabled') {
    return was === 'pending' ? `declined ${name}` : `switched off the account of ${name}`
  }
  const given = role && (writer_from === 'community' ? 'Community writer' : roleNames[role])
  if (was === 'pending') return `let ${name} in as ${given}`
  if (was === 'disabled') return `switched on the account of ${name} as ${given}`
  return `made ${name} ${given}`
}

const plain = (field: string) => field.replace(/_(at|id)$/, '').replaceAll('_', ' ')

/** The ID of the account that a line is about. */
export function accountIn({ table_name, row_id, details }: ActivityRow) {
  if (table_name === 'staff_accounts') return row_id
  return (details as { account?: string } | null)?.account ?? null
}

/** Columns that the database fills. Nobody typed them. */
const byItself = ['search', 'updated_at']

/**
 * One line of the Activity list. The database never saves what was typed, only which fields changed and
 * which role was given. `names` are the names of accounts by their ID, for lines about an account.
 */
export function activityLine(row: ActivityRow, names?: Map<string, string>) {
  const who = row.actor_name || 'Someone who left'
  const name = names?.get(accountIn(row) ?? '') || 'someone'
  const line = (text: string, icon: IconName, fields = '') => ({
    text: `${who} ${text}`,
    icon,
    fields,
  })

  if (row.action === 'second_step_reset') return line(`reset the second step of ${name}`, 'lock')
  if (row.action === 'ai_for') {
    const { from, to } = row.details as { from: string; to: string }
    const label = (who: string) => aiChoices.find(({ value }) => value === who)?.label ?? who
    return line(
      `changed who may use AI tools: from “${label(from)}” to “${label(to)}”`,
      'smart-toy',
    )
  }
  const own = named[row.action]
  if (own && row.action.startsWith('ai_')) {
    const { client, tool, account } = row.details as Record<string, string | undefined>
    const whose = account && account !== row.actor ? ` of ${name}` : ''
    const used = tool ? `, tool ${tool}` : ''
    return line(`${own[0]} ${clientName(client)}${whose}${used}`, own[1])
  }
  if (own) return line(...own)
  const isAccount = row.table_name === 'staff_accounts'
  if (isAccount && row.details && 'status' in (row.details as object)) {
    const change = row.details as AccountChange
    return line(
      row.fields?.join() === 'rights'
        ? `changed the rights of ${name}`
        : accountChange(change, name),
      'person-add',
      [listed('Added', change.plus), listed('Taken away', change.minus)].filter(Boolean).join('. '),
    )
  }
  const [thing, icon] = things[row.table_name ?? ''] ?? ['something', 'edit']
  const did = isAccount ? null : deed(row)
  const withAi = (row.details as { ai?: boolean } | null)?.ai ? ' with AI' : ''
  const typed = (row.fields ?? []).filter((field) => !byItself.includes(field))
  const what = isAccount ? `the account of ${name}` : row.title ? `${thing}: ${row.title}` : thing
  return line(
    `${did ?? verbs[row.action] ?? 'changed'} ${what}${withAi}`,
    did === 'deleted' ? 'delete' : icon,
    row.action === 'update' && typed.length > 0 && !did
      ? `Changed: ${typed.map(plain).join(', ')}`
      : '',
  )
}
