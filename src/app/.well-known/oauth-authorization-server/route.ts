import { connection } from 'next/server'
import { ifAiIsOn, reply } from '@/lib/ai/door'
import { aiAddress, aiScope } from '@/lib/db/ai'

/** Tells an AI tool how to connect: only with a one-time code and PKCE, and the answer goes only to a tool we know or to the person's own computer. */
export async function GET() {
  await connection()
  return ifAiIsOn('ai.about', async () => {
    const { origin } = new URL(aiAddress)
    return reply({
      issuer: origin,
      authorization_endpoint: `${origin}/dashboard/settings/connect`,
      token_endpoint: `${aiAddress}/token`,
      registration_endpoint: `${aiAddress}/register`,
      scopes_supported: [aiScope],
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_methods_supported: ['none'],
      code_challenge_methods_supported: ['S256'],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    })
  })
}
