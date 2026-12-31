import 'server-only'
import { aiIsOn } from '../db/ai'
import { DatabaseError } from '../db/must'
import { logProblem } from '../log'

const headers = { 'Cache-Control': 'no-store' }
const nothingHere = () => new Response(null, { status: 404, headers })

export const reply = (body: object, status = 200, more?: Record<string, string>) =>
  Response.json(body, { status, headers: { ...headers, ...more } })

/** For every address of the server for AI tools: as long as the switch is off, there is nothing. */
export async function ifAiIsOn(name: string, work: () => Promise<Response>) {
  try {
    return (await aiIsOn()) ? await work() : nothingHere()
  } catch (error) {
    if (error instanceof DatabaseError && error.message === 'switched_off') return nothingHere()
    logProblem(name, { kind: error instanceof Error ? error.name : 'unknown' })
    return reply({ error: 'temporarily_unavailable' }, 503)
  }
}
