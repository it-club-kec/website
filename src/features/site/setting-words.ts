import type { IconName } from '@/components/icon-names'

/** What the page for links and switches shares with the server. It has no Zod, because the browser gets it. */

export type SettingWords = {
  discord: string
  instagram: string
  facebook: string
  github: string
  linkedin: string
  youtube: string
  place: string
  socialName: string
  answerTime: string
}

/** In the order of the footer. */
export const socialSites = {
  discord: { label: 'Discord', icon: 'brand-discord' },
  instagram: { label: 'Instagram', icon: 'brand-instagram' },
  facebook: { label: 'Facebook', icon: 'brand-facebook' },
  github: { label: 'GitHub', icon: 'brand-github' },
  linkedin: { label: 'LinkedIn', icon: 'brand-linkedin' },
  youtube: { label: 'YouTube', icon: 'brand-youtube' },
} as const satisfies Record<string, { label: string; icon: IconName }>

export const switches = {
  registration: {
    label: 'Event registration',
    column: 'registration_on',
    off: 'nobody can save a seat or register a team. People who have a seat keep it.',
  },
  forms: {
    label: 'Public forms',
    column: 'forms_on',
    off: 'Contact, joining, the waiting list and feedback take nothing new.',
  },
  flags: {
    label: 'CTF flags',
    column: 'flags_on',
    off: 'no team can send a flag. The points they have stay.',
  },
  certificates: {
    label: 'Certificates',
    column: 'certificates_on',
    off: 'nobody can make, check or open a certificate.',
  },
  email: {
    label: 'Emails',
    column: 'email_on',
    off: 'emails wait until you switch them on again. Login emails still go out.',
  },
} as const
export type SwitchName = keyof typeof switches

export const aiChoices = [
  {
    value: 'nobody',
    label: 'Nobody',
    description: 'Nobody can connect one, and all are disconnected.',
  },
  { value: 'super_admins', label: 'Only super admins', description: 'To try it first.' },
  {
    value: 'everybody',
    label: 'Everybody on the team',
    description: 'Each tool can do only what its person ticks and may do.',
  },
] as const
export type AiFor = (typeof aiChoices)[number]['value']
