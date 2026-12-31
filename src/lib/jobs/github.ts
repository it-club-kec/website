import 'server-only'
import { z } from 'zod'
import { adminDb } from '../db/admin'
import { must } from '../db/must'
import { env } from '../env'
import { logProblem } from '../log'
import { oneLine } from '../plain-text'

/** GitHub answers 60 questions an hour without a token, and 5000 with one. */
const mostAtOnce = env.GITHUB_TOKEN ? 60 : 1
const perPage = 100
const mostPages = 10

const ask = (path: string, etag = '') =>
  fetch(`https://api.github.com/repos/${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'website',
      ...(env.GITHUB_TOKEN && { Authorization: `Bearer ${env.GITHUB_TOKEN}` }),
      ...(etag && { 'If-None-Match': etag }),
    },
    cache: 'no-store',
    signal: AbortSignal.timeout(8_000),
  })

const about = z.object({ id: z.int().positive(), private: z.boolean() })
const commits = z.array(
  z.object({
    sha: z.string().regex(/^[0-9a-f]{40,64}$/),
    commit: z.object({
      message: z.string(),
      committer: z.object({ date: z.iso.datetime({ offset: true }) }).nullable(),
    }),
  }),
)

/** `unknown` when GitHub does not answer. Then nobody should be sent away because of it. */
export async function isPublicRepository(name: string): Promise<'yes' | 'no' | 'unknown'> {
  try {
    const answer = await ask(name)
    if (answer.status === 404) return 'no'
    if (!answer.ok) return 'unknown'
    return about.parse(await answer.json()).private ? 'no' : 'yes'
  } catch {
    return 'unknown'
  }
}

type Due = {
  repository: number
  name: string
  since: string
  until: string
  etag: string
  is_known: boolean
}

async function look({ repository, name, since, until, etag, is_known }: Due) {
  let id: number | undefined
  if (!is_known) {
    const answer = await ask(name)
    if (!answer.ok) return
    const found = about.parse(await answer.json())
    if (found.private) return
    id = found.id
  }
  const time = (at: string) => encodeURIComponent(new Date(at).toISOString())
  const address = `${name}/commits?since=${time(since)}&until=${time(until)}&per_page=${perPage}`
  const all: z.output<typeof commits> = []
  let newest = ''
  for (let page = 1; page <= mostPages; page++) {
    const answer = await ask(`${address}&page=${page}`, page === 1 ? etag : '')
    if (answer.status === 304) return
    // 409: the repository is still empty.
    if (answer.status === 409) break
    if (!answer.ok) return
    if (page === 1) newest = answer.headers.get('etag') ?? ''
    const some = commits.parse(await answer.json())
    all.push(...some)
    if (some.length < perPage) break
  }
  must(
    await adminDb.rpc('repository_looked', {
      p_repository: repository,
      p_name: name,
      p_github_id: id ?? null,
      p_etag: newest,
      p_commits: all.flatMap(({ sha, commit: { message, committer } }) =>
        committer
          ? [
              {
                sha,
                // Postgres refuses an empty byte and half an emoji.
                message: oneLine(message.toWellFormed().split('\n')[0] ?? '').slice(0, 200),
                at: committer.date,
              },
            ]
          : [],
      ),
    }),
  )
}

/** Reads the new commits of the teams of running hackathons. Called every minute. */
export async function lookAtRepositories() {
  const due = must(await adminDb.rpc('repositories_to_look', { p_most: mostAtOnce }))
  for (let first = 0; first < due.length; first += 10) {
    const answers = await Promise.allSettled(due.slice(first, first + 10).map(look))
    for (const answer of answers)
      if (answer.status === 'rejected')
        logProblem('github.look', {
          kind: answer.reason instanceof Error ? answer.reason.name : 'unknown',
        })
  }
  return due.length
}
