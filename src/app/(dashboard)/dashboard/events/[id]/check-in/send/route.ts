import { sendCheckIns } from '@/features/check-in/send'

/**
 * An address and not a server action, because a phone that was offline during a new release still knows
 * it, and because the page can stop waiting for a bad connection. Next checks where an action comes
 * from, so this has to do it too.
 */
export async function POST(request: Request) {
  const from = request.headers.get('origin')
  if (!from || !URL.canParse(from) || new URL(from).host !== request.headers.get('host')) {
    return new Response(null, { status: 403 })
  }
  const body: unknown = await request.json().catch(() => null)
  // The action checks every value itself.
  return Response.json(await sendCheckIns(body as Parameters<typeof sendCheckIns>[0]))
}
