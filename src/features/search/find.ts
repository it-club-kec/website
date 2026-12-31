import 'server-only'
import { connection } from 'next/server'
import { DatabaseError } from '@/lib/db/must'
import { visitorAddress, withinLimits } from '@/lib/limits'
import { logProblem } from '@/lib/log'
import { searchSite, type SearchResult } from './queries'
import { cleanWords } from './words'

export type Found = SearchResult[] | 'nothing-typed' | 'one-letter' | 'too-many' | 'broken'

/** What someone typed is private, so a problem is logged without the words. */
export async function find(typed: string): Promise<Found> {
  const { length } = cleanWords(typed)
  if (length < 2) return length === 0 ? 'nothing-typed' : 'one-letter'
  // Next tries the page without a visitor first and stops it halfway, which would be logged as a problem.
  await connection()
  try {
    // A whole computer lab can share one address, so this is far more than one person needs.
    const allowed = await withinLimits([
      { key: `search:${await visitorAddress()}`, max: 60, seconds: 60 },
    ])
    return allowed ? await searchSite(typed) : 'too-many'
  } catch (error) {
    logProblem('search', { code: error instanceof DatabaseError ? error.code : 'unknown' })
    return 'broken'
  }
}
