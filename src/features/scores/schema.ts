import { z } from 'zod'
import { arenas } from '@/features/dristi/arena'
import { registerTeamSchema } from '@/features/dristi/schema'
import { emailField } from '@/lib/person-fields'
import { repositoryLink } from '@/features/dristi/repository-link'
import { oneLine } from '@/lib/plain-text'

export const id = z.int().positive()

/** What a list sends: the ID as text, or nothing. */
const chosen = z
  .string()
  .regex(/^\d{0,15}$/, 'Choose one.')
  .transform((text) => (text ? Number(text) : null))

const teamSize = z.coerce
  .number('Write a number.')
  .int('Write a whole number.')
  .min(1, 'Use 1 or more.')
  .max(10, 'Use 10 or less.')

export const planSchema = z.strictObject({
  festival: id,
  arena: z.enum(arenas),
  event: chosen,
  teamSize: teamSize.default(4),
  /** What the page showed, so nobody overwrites a plan they have not seen. */
  was: z.strictObject({ event: id, teamSize: id }).nullable(),
})

const requestId = z.uuid('Load the page again and try once more.')
const { team: teamName, name, others } = registerTeamSchema.shape

export const addTeamSchema = z.strictObject({
  requestId,
  event: id,
  team: teamName,
  name,
  /** An organizer at the door may not have it. */
  email: z.literal('').or(emailField),
  others,
})
export const newCodeSchema = z.strictObject({ requestId, team: id })
export const blockSchema = z.strictObject({ team: id, blocked: z.boolean() })

export const pointsSchema = z
  .strictObject({
    requestId,
    team: id,
    way: z.enum(['give', 'take']),
    points: z.coerce
      .number('Write a number.')
      .int('Write a whole number.')
      .min(1, 'Use 1 or more.')
      .max(10_000, 'Use 10000 or less.'),
    reason: z
      .string()
      .max(1000, 'Use at most 120 characters.')
      .transform(oneLine)
      .pipe(z.string().min(1, 'Write a reason.').max(120, 'Use at most 120 characters.')),
    /** The person saw that the same line is there already and means it. */
    again: z.boolean(),
  })
  .transform(({ way, points, ...rest }) => ({ ...rest, points: way === 'give' ? points : -points }))
export const undoSchema = z.strictObject({ requestId, entry: id })

export const connectSchema = z.strictObject({ team: id, repository: repositoryLink })

export const ownSchema = z.strictObject({
  event: id,
  teamSize,
  scoring: z.enum(['commits', 'points'], 'Choose one.'),
})
export const ownEndSchema = z.strictObject({ event: id })
