import { z } from 'zod'
import { clientById, registeredId } from './clients'

const registerSchema = z.object({
  redirect_uris: z.array(z.string().max(200)).min(1).max(10),
  client_name: z.unknown().optional(),
})

/**
 * What a tool gets when it registers. Nothing is saved and no address in it is trusted: the connect page checks the
 * one that is used.
 */
export function registerClient(sent: unknown) {
  const { success, data } = registerSchema.safeParse(sent)
  if (!success) return null
  const id = registeredId(data.client_name)
  const { name, canReturnTo } = clientById(id)!
  if (!data.redirect_uris.some(canReturnTo)) return null
  return {
    client_id: id,
    client_name: name,
    // All of them: Cursor sends three and stops when one is missing in the answer.
    redirect_uris: data.redirect_uris,
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    token_endpoint_auth_method: 'none',
  }
}
