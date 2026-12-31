import { connection } from 'next/server'
import { adminDb } from '@/lib/db/admin'

/** An outside monitor calls this, because a stopped scheduler cannot report itself. */
export async function GET() {
  await connection()
  const { data, error } = await adminDb.rpc('health')
  const isWell = !error && data === true
  return new Response(isWell ? 'ok' : 'not ok', {
    status: isWell ? 200 : 503,
    headers: { 'Cache-Control': 'no-store' },
  })
}
