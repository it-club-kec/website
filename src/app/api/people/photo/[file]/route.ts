import { publicDb } from '@/lib/db/public'
import { must } from '@/lib/db/must'
import { sessionDb } from '@/lib/db/session'
import { logProblem } from '@/lib/log'
import { photoFile, readPhoto } from '@/lib/storage/person-photos'

const names = /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.webp$/

/** Kept shortly by the CDN, because nobody can call a photo back from there. */
const forEverybody = 'public, max-age=3600, s-maxage=300'
const forStaff = 'private, no-store'

const no = (status: number) =>
  new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })

/** The database says who may see the photo: everybody while the person is on the site, else only staff. */
export async function GET(_: Request, { params }: RouteContext<'/api/people/photo/[file]'>) {
  try {
    const [, file] = names.exec((await params).file) ?? []
    if (!file) return no(404)
    const find = async (db: Pick<typeof publicDb, 'from'>) =>
      must(await db.from('person_photos').select('file').eq('file', file).maybeSingle())
    const shown = await find(publicDb)
    const row = shown ?? (await find(await sessionDb()))
    if (!row) return no(404)
    const photo = await readPhoto(photoFile(file))
    if (!photo) return no(404)
    return new Response(new Uint8Array(photo), {
      headers: {
        'Content-Type': 'image/webp',
        'Cache-Control': shown ? forEverybody : forStaff,
        'X-Robots-Tag': 'noindex',
      },
    })
  } catch (error) {
    logProblem('people.photo', { kind: error instanceof Error ? error.name : 'unknown' })
    return no(500)
  }
}
