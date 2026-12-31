import 'server-only'
import type { z } from 'zod'
import type { ActionResult } from '../action-result'
import type { Right } from '../auth/rights'
import type { Staff } from '../auth/staff'
import type { SessionDb } from '../db/session'
import type { Kind } from './kinds'

/** `content` holds every word that a person wrote. The server marks it, so it never looks like our own words. */
type Answer = { content?: object } & Record<string, unknown>

/** `read` changes nothing. There is no tool for an action with the mark `person`. */
export type AiTool<Input extends z.ZodType = z.ZodType> = {
  name: string
  title: string
  /** With a list, one of them is enough. Null is for everybody who is connected. */
  right: Right | readonly Right[] | null
  kind: 'read' | Exclude<Kind, 'person'>
  /** For the AI: what it does, when to use it, and what it does not do. */
  about: string
  input: Input
  /** `db` and every action of the dashboard work as the AI of `staff`. */
  run: (context: { values: z.output<Input>; staff: Staff; db: SessionDb }) => Promise<Answer>
}

export const aiTool = <Input extends z.ZodType>(one: AiTool<Input>) => one as unknown as AiTool

/** Only words of our own: the AI reads them and knows what to do next. */
export class ToolProblem extends Error {}

export const readAgain =
  'Somebody changed this since you read it. Nothing was saved. Read it again, then repeat only your own change.'

/** The answer of an action, or its problem in words for the AI. */
export async function done<Data>(answer: Promise<ActionResult<Data>>) {
  const result = await answer
  if (result.ok) return result.data
  const { problem, message, fields } = result
  if (problem === 'changed') throw new ToolProblem(readAgain)
  if (problem === 'not_allowed') {
    throw new ToolProblem('You may not change this. It can also be gone. Read it again to see.')
  }
  if (!fields) throw new ToolProblem(message)
  const each = Object.entries(fields).map(([name, words]) => `${name}: ${words}`)
  throw new ToolProblem(`Nothing was saved. ${each.join(' ')}`)
}
