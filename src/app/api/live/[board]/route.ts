import { readBoard } from '@/features/dristi/queries'
import { logProblem } from '@/lib/log'

/**
 * Our host keeps one answer for everyone, so the database is asked at most every 15 seconds, however many
 * people watch. While a new one is made, or when that fails, it gives the old one for 45 seconds more.
 */
const shared = 'public, max-age=0, s-maxage=15, stale-while-revalidate=45, stale-if-error=45'

export async function GET(request: Request, { params }: RouteContext<'/api/live/[board]'>) {
  // Our host keeps one answer for each address, so `?x=1`, `?x=2` would all reach the database.
  if (new URL(request.url).search) return Response.json(null, { status: 404 })
  const { board } = await params
  try {
    const answer = await readBoard(board)
    if (answer === undefined) return Response.json(null, { status: 404 })
    return Response.json(answer, { headers: { 'Cache-Control': shared } })
  } catch (error) {
    logProblem('live', { kind: error instanceof Error ? error.name : 'unknown' })
    return Response.json(null, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  }
}
