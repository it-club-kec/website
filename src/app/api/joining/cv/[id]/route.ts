import { ActionProblem } from '@/lib/action-result'
import { requireStaff } from '@/lib/auth/staff'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import { logProblem } from '@/lib/log'
import { readCv } from '@/lib/storage/cvs'

const no = (status: number) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

/** Only as a download, so a file from a visitor never opens as a page of our site. */
export async function GET(_: Request, { params }: RouteContext<'/api/joining/cv/[id]'>) {
  try {
    await requireStaff({ right: 'inbox' })
    const { id } = await params
    if (!/^\d{1,15}$/.test(id)) return no(404)
    const db = await sessionDb()
    const row = must(await db.from('join_requests').select('cv').eq('id', Number(id)).maybeSingle())
    const pdf = row?.cv && (await readCv(row.cv))
    if (!pdf) return no(404)
    return new Response(new Uint8Array(pdf), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="cv-${id}.pdf"`,
        'Content-Security-Policy': "default-src 'none'; sandbox",
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    if (error instanceof ActionProblem) return no(403)
    logProblem('joining.cv', { kind: error instanceof Error ? error.name : 'unknown' })
    return no(500)
  }
}
