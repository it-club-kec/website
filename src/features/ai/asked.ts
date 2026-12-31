import 'server-only'
import { aiAddress, isAiAddress } from '@/lib/db/ai'
import { askedSchema, type Asked } from './schema'

/** Reads the address of the connect page. Null when a part is missing, wrong or not for our server. */
export function readAsked(query: Record<string, string | string[] | undefined>): Asked | null {
  const isForUs =
    query.response_type === 'code' &&
    query.code_challenge_method === 'S256' &&
    isAiAddress(query.resource)
  const asked = askedSchema.safeParse({
    client: query.client_id,
    redirect: query.redirect_uri,
    challenge: query.code_challenge,
    state: query.state ?? '',
  })
  return isForUs && asked.success ? asked.data : null
}

/** Call it only with what `askedSchema` let through: that address belongs to the tool. */
export function wayBack({ redirect, state }: Asked, answer: { code: string } | { error: string }) {
  const url = new URL(redirect)
  const parts = { ...answer, ...(state && { state }), iss: new URL(aiAddress).origin }
  for (const [name, value] of Object.entries(parts)) url.searchParams.set(name, value)
  return url.href
}
