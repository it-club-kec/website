import { ifAiIsOn, reply } from '@/lib/ai/door'
import { registerClient } from '@/lib/ai/register'

const largest = 8 * 1024

/**
 * For AI tools that are not on our list. It saves nothing and opens nothing: the person still has to log in and say yes.
 * It has no limit, because one would cost more than the answer and could lock out a whole campus behind one address.
 */
export const POST = (request: Request) =>
  ifAiIsOn('ai.register', async () => {
    if (Number(request.headers.get('content-length')) > largest) return refuse()
    const text = await request.text()
    const client = text.length <= largest && registerClient(read(text))
    return client ? reply(client, 201) : refuse()
  })

const refuse = () =>
  reply(
    {
      error: 'invalid_redirect_uri',
      error_description: 'The answer can only go to a program on the same computer.',
    },
    400,
  )
function read(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
