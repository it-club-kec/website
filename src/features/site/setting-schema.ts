import { z } from 'zod'
import { oneLine } from '@/lib/plain-text'
import { clubLinks, discordInvite } from '@/lib/profile-links'
import { aiChoices, switches, type SwitchName } from './setting-words'

const words = z
  .string()
  .max(160, 'Use at most 80 letters.')
  .transform(oneLine)
  .pipe(z.string().max(80, 'Use at most 80 letters.'))

export const settingsSchema = z.strictObject({
  version: z.int(),
  discord: discordInvite,
  ...clubLinks,
  place: words,
  socialName: words,
  answerTime: words,
})

export const switchSchema = z.strictObject({
  name: z.enum(Object.keys(switches) as [SwitchName, ...SwitchName[]]),
  on: z.boolean(),
})
export const aiForSchema = z.strictObject({ who: z.enum(aiChoices.map(({ value }) => value)) })
