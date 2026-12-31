import { z } from 'zod'
import { adminDb } from '@/lib/db/admin'
import { must } from '@/lib/db/must'
import { brokenLimit, visitorAddress } from '@/lib/limits'
import { isLinkCode } from '@/lib/links'
import { logProblem } from '@/lib/log'
import { readCertificate } from '@/lib/storage/certificates'

const input = z.strictObject({
  id: z.string().regex(/^[A-Z]{2}\d{2}-[0-9A-Z]{4}-[0-9A-Z]{2}$/),
  version: z.int().positive(),
  code: z.string().min(1).max(100),
})

const no = (status: number) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

/** The finished PDF for the person who got our email. Without the code of the link, no answer differs. */
export async function POST(request: Request) {
  try {
    const address = await visitorAddress()
    if (await brokenLimit([{ key: `certificates.file:${address}`, max: 30, seconds: 60 }])) {
      return no(429)
    }
    const { success, data } = input.safeParse(await request.json().catch(() => null))
    if (!success || !isLinkCode('certificate', data, data.code)) return no(404)
    const path = must(
      await adminDb.rpc('certificate_file', { p_public_id: data.id, p_link_version: data.version }),
    ) as string | null
    if (!path) return no(404)
    return new Response(new Uint8Array(await readCertificate(path)), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="certificate-${data.id}.pdf"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (error) {
    logProblem('certificates.file', { kind: error instanceof Error ? error.name : 'unknown' })
    return no(500)
  }
}
