import { ifAiIsOn, reply } from '@/lib/ai/door'
import { answerAi } from '@/lib/ai/server'
import { aiAddress, aiPerson, aiScope, startTool } from '@/lib/db/ai'
import { withinLimits } from '@/lib/limits'

export const maxDuration = 30

const { origin, pathname } = new URL(aiAddress)
const whereToLogIn = `resource_metadata="${origin}/.well-known/oauth-protected-resource${pathname}", scope="${aiScope}"`
const largest = 256 * 1024

/** The one address for AI tools (docs/MCP.md). No session is kept: each request shows its key. */
export const POST = (request: Request) =>
  ifAiIsOn('ai', async () => {
    // A web page of somebody else must not talk to it through the browser of a visitor.
    const page = request.headers.get('origin')
    if (page && page !== origin) return reply({ error: 'forbidden' }, 403)

    const given = request.headers.get('authorization')
    const key = /^Bearer (kec_[\w-]+)$/i.exec(given ?? '')?.[1]
    const person = key && (await aiPerson(key))
    if (!person) {
      const wrong = given ? 'error="invalid_token", ' : ''
      return reply({ error: 'invalid_token' }, 401, {
        'WWW-Authenticate': `Bearer ${wrong}${whereToLogIn}`,
      })
    }
    if (!(await withinLimits([{ key: `ai:${person.userId}`, max: 120, seconds: 60 }]))) {
      return reply({ error: 'too_many' }, 429, { 'Retry-After': '60' })
    }
    if (Number(request.headers.get('content-length')) > largest) return tooBig()
    const text = await request.text()
    if (text.length > largest) return tooBig()
    const asked = read(text)
    // A list of calls would count as one. The newest versions of MCP have none.
    if (!asked || Array.isArray(asked)) return reply({ error: 'one_message_only' }, 400)
    const answer = await answerAi(request, asked, person.rights, (tool) => startTool(key, tool))
    answer.headers.set('Cache-Control', 'private, no-store')
    return answer
  })

const tooBig = () => reply({ error: 'too_big' }, 413)
function read(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
