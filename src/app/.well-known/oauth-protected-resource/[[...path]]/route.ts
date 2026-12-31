import { ifAiIsOn, reply } from '@/lib/ai/door'
import { aiAddress, aiScope } from '@/lib/db/ai'

type Context = RouteContext<'/.well-known/oauth-protected-resource/[[...path]]'>

/** Tools look here first, with and without the path of the server behind it. */
export const GET = (_: Request, { params }: Context) =>
  ifAiIsOn('ai.about', async () => {
    const { origin, pathname } = new URL(aiAddress)
    const { path } = await params
    if (path && `/${path.join('/')}` !== pathname) return new Response(null, { status: 404 })
    return reply({
      resource: aiAddress,
      resource_name: 'KEC IT Club',
      authorization_servers: [origin],
      scopes_supported: [aiScope],
      bearer_methods_supported: ['header'],
    })
  })
