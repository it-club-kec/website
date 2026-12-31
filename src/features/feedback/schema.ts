import { z } from 'zod'

const text = z.string().trim().max(1000, 'Use at most 1000 characters.')
const question = z
  .string()
  .trim()
  .min(1, 'Write a question.')
  .max(120, 'Use at most 120 characters.')

const link = {
  id: z.uuid(),
  version: z.int().positive(),
  code: z.string().min(1).max(100),
}
export const linkSchema = z.strictObject(link)
export const answerSchema = z.strictObject({
  link: z.strictObject(link),
  mood: z.enum(['1', '2', '3', '4'], 'Choose one.').transform(Number),
  liked: text,
  better: text,
})
export const eventSchema = z.strictObject({ event: z.int().positive() })
export const questionsSchema = z.strictObject({
  event: z.int().positive(),
  liked: question,
  better: question,
})
