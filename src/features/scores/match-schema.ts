import { z } from 'zod'
import { oneLine } from '@/lib/plain-text'
import { mostTeams } from './knockout'
import { momentField } from './moment'

const id = z.int().positive()
const game = z
  .string()
  .max(400, 'Use at most 40 letters.')
  .transform(oneLine)
  .pipe(z.string().min(1, 'Write the name of the game.').max(40, 'Use at most 40 letters.'))

export const planGameSchema = z.strictObject({
  event: id,
  game,
  teams: z
    .array(z.string().regex(/^\d{1,15}$/), 'Choose the teams.')
    .min(2, 'Choose two teams or more.')
    .max(mostTeams, `Choose at most ${mostTeams} teams.`)
    .transform((ids) => [...new Set(ids.map(Number))])
    .refine((ids) => ids.length >= 2, 'Choose two teams or more.'),
  starts: momentField.optional(),
  minutes: z.coerce
    .number('Write a number.')
    .int('Write a whole number.')
    .min(1, 'Use 1 or more.')
    .max(600, 'Use 600 or less.')
    .default(20),
})
export const removeGameSchema = z.strictObject({ event: id, game: z.string().min(1).max(40) })

const team = z
  .string()
  .regex(/^\d{0,15}$/, 'Choose a team.')
  .transform((text) => (text ? Number(text) : null))
export const changeMatchSchema = z
  .strictObject({
    id,
    version: id,
    /** Left out for a side whose team comes from an earlier match. */
    team1: team.optional(),
    team2: team.optional(),
    starts: momentField.optional(),
  })
  .refine(({ team1, team2 }) => !team1 || team1 !== team2, {
    path: ['team2'],
    message: 'Choose two different teams.',
  })

const score = z.coerce
  .number('Write a number.')
  .int('Write a whole number.')
  .min(0, 'Use 0 or more.')
  .max(100_000, 'This is too much.')
export const resultSchema = z
  .strictObject({
    id,
    version: id,
    state: z.enum(['next', 'live', 'done']),
    score1: score,
    score2: score,
    /** What the page showed, because the same numbers for other teams are another result. */
    teams: z.tuple([id.nullable(), id.nullable()]),
    /** The person knows that a later match loses its result. */
    clearLater: z.boolean(),
  })
  .refine(({ state, score1, score2 }) => state !== 'done' || score1 !== score2, {
    path: ['score2'],
    message: 'Somebody has to win. Give one team more, or choose "Still playing".',
  })
