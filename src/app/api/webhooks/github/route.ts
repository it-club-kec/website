import { createHmac } from 'node:crypto'
import { z } from 'zod'
import { adminDb } from '@/lib/db/admin'
import { must } from '@/lib/db/must'
import { env } from '@/lib/env'
import { sameSecret } from '@/lib/hash'
import { logProblem } from '@/lib/log'
import { oneLine } from '@/lib/plain-text'

/** A push names every file it touches, and a first push can hold thousands. Our host allows 4.5 MB. */
const largest = 4 * 1024 * 1024

const files = z.array(z.unknown()).default([])
const push = z.object({
  repository: z.object({ id: z.int().positive(), full_name: z.string().min(3).max(200) }),
  commits: z
    .array(
      z.object({
        id: z.string().regex(/^[0-9a-f]{40,64}$/),
        message: z.string(),
        added: files,
        removed: files,
        modified: files,
      }),
    )
    .default([]),
})

/**
 * The first line with words. Postgres refuses an empty byte and half an emoji, and would refuse the
 * whole push with it.
 */
function headline(message: string) {
  const lines = message
    .slice(0, 2000)
    .toWellFormed()
    .split(/[\n\r]/)
    .map(oneLine)
  return lines.find((line) => /[\p{L}\p{N}]/u.test(line)) ?? lines.find(Boolean) ?? ''
}

const answer = (status: number) => new Response(status === 200 ? 'ok' : 'no', { status })

export async function POST(request: Request) {
  const secret = env.GITHUB_WEBHOOK_SECRET
  if (!secret) return new Response(null, { status: 404 })
  const id = request.headers.get('x-github-delivery') ?? ''
  if (!/^[\w-]{1,100}$/.test(id)) return answer(401)
  if (Number(request.headers.get('content-length')) > largest) return answer(413)
  const body = Buffer.from(await request.arrayBuffer())
  if (body.length > largest) return answer(413)
  const signature = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`
  if (!sameSecret(request.headers.get('x-hub-signature-256') ?? '', signature)) return answer(401)
  if (request.headers.get('x-github-event') !== 'push') return answer(200)

  try {
    const { repository, commits } = push.parse(JSON.parse(body.toString('utf8')))
    must(
      await adminDb.rpc('github_push', {
        p_delivery_id: id,
        p_github_id: repository.id,
        p_full_name: repository.full_name,
        p_commits: commits.map(({ id: sha, message, added, removed, modified }) => ({
          sha,
          message: headline(message),
          files: added.length + removed.length + modified.length,
        })),
      }),
    )
    return answer(200)
  } catch (error) {
    const kind = error instanceof Error ? error.name : 'unknown'
    logProblem('webhook.github', { kind })
    // GitHub does not send it again by itself. A maintainer can, from the page of the app.
    return answer(kind === 'SyntaxError' || kind === 'ZodError' ? 400 : 500)
  }
}
