import { z } from 'zod'
import { newsFields } from '@/features/contacts/schema'
import { emailField, nameField } from '@/lib/person-fields'
import { oneLine } from '@/lib/plain-text'
import { arenas } from './arena'
import { repositoryLink } from './repository-link'
import { isPlainCode, plainCode } from './team-code'

const teamName = z
  .string('Write a team name.')
  .max(400, 'Use at most 40 letters.')
  .transform(oneLine)
  .pipe(
    z
      .string()
      .regex(/[\p{L}\p{N}]/u, 'Write a team name.')
      .max(40, 'Use at most 40 letters.'),
  )

/** The most people in one team that the database can hold. Each event has its own, smaller number. */
const most = 10
const others = z
  .string()
  .max(most * 200, 'Write one name on each line.')
  .transform((text, context) => {
    const names = text
      .split(/[\n\r]/)
      .filter((line) => oneLine(line))
      .map((line) => nameField.safeParse(line))
    const good = names.flatMap(({ data }) => data ?? [])
    // One field on the page, so one message, and not one for each line.
    const wrong = (message: string) =>
      void context.issues.push({ code: 'custom', message, input: text })
    if (good.length < names.length) wrong('Write only names, one on each line.')
    else if (names.length >= most) wrong(`A team has at most ${most} people.`)
    return good
  })

export const registerTeamSchema = z.strictObject({
  requestId: z.uuid('Load the page again and try once more.'),
  event: z
    .string('Choose an event.')
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Choose an event.'),
  team: teamName,
  name: nameField,
  email: emailField,
  others,
  rules: z.literal(true, 'Read the rules first, then tick this box.'),
  ...newsFields,
})

const code = z.string().max(100, 'A team code has 12 letters and numbers.').transform(plainCode)
const wholeCode = code.refine(isPlainCode, 'A team code has 12 letters and numbers.')

export const enterCodeSchema = z.strictObject({ code: wholeCode })

export const ownRepositorySchema = z.strictObject({
  event: z.string().max(80),
  code: wholeCode,
  repository: repositoryLink,
})

export const forgetTeamSchema = z.strictObject({ arena: z.enum(arenas) })

export const flagSchema = z.strictObject({
  challenge: z.int().positive(),
  flag: z.string('Write the flag.').trim().min(1, 'Write the flag.').max(500, 'This is too long.'),
  /** Empty when this device knows the team already. */
  code: z.union([code.refine((typed) => typed === ''), wholeCode], {
    error: 'A team code has 12 letters and numbers.',
  }),
})
