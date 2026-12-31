import { Readable } from 'node:stream'
import { draftWith } from '@/features/certificates/by-hand'
import { groupById } from '@/features/certificates/queries'
import { areFilesOpen } from '@/features/certificates/unlocked'
import { ActionProblem } from '@/lib/action-result'
import { adminOnly, requireStaff } from '@/lib/auth/staff'
import { type Finished, finishedOfGroup, finishedOne } from '@/lib/db/certificates'
import { certificateLink } from '@/lib/links'
import { logProblem } from '@/lib/log'
import { spreadsheet } from '@/lib/spreadsheet'
import { readCertificate } from '@/lib/storage/certificates'
import { zip } from '@/lib/zip'

export const maxDuration = 300

const number = (value: string | null) => (value && /^\d{1,15}$/.test(value) ? Number(value) : null)
/** A name for every computer. Also no dot in front, and no letters that change the direction. */
const fileName = (words: string) =>
  words
    .normalize('NFC')
    .replace(/[\\/:*?"<>|\p{C}]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^\.+/, '')
    .slice(0, 80) || 'certificate'

const nameOf = ({ name, id }: Finished) => `${fileName(name)} - ${id}.pdf`

const answer = (body: BodyInit, type: string, name: string) =>
  new Response(body, {
    headers: {
      'Content-Type': type,
      'Content-Disposition': `attachment; filename="${name.replace(/[^\x20-\x7e]|"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name).replaceAll("'", '%27')}`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })

/** A few at a time, in order. More would only wait in memory for a slow download. */
async function* filesOf(people: Finished[]) {
  yield {
    name: 'people.csv',
    data: Buffer.from(
      spreadsheet([
        ['Name', 'Email', 'Certificate ID', 'Private link'],
        ...people.map((one) => [one.name, one.email ?? '', one.id, certificateLink(one)]),
      ]),
    ),
  }
  const missing: string[] = []
  const open = (one: Finished) =>
    readCertificate(one.path).catch(() => {
      missing.push(nameOf(one))
      return null
    })
  const waiting: { one: Finished; data: Promise<Buffer | null> }[] = []
  let next = 0
  while (next < people.length || waiting.length) {
    while (waiting.length < 6 && next < people.length) {
      const one = people[next]!
      waiting.push({ one, data: open(one) })
      next += 1
    }
    const { one, data } = waiting.shift()!
    const pdf = await data
    if (pdf) yield { name: nameOf(one), data: pdf }
  }
  if (missing.length) {
    logProblem('certificates.zip', { missing: missing.length })
    const words = ['These files could not be read. Download the group again later.', ...missing]
    yield { name: 'MISSING.txt', data: Buffer.from(words.join('\r\n')) }
  }
}

/** All files of a group, or with `?one=9` a single one, `&as=draft` as an email that is not sent. */
export async function GET(
  request: Request,
  { params }: RouteContext<'/api/certificates/[group]'>,
): Promise<Response> {
  let staff
  try {
    staff = await requireStaff(adminOnly)
  } catch (error) {
    if (error instanceof ActionProblem) return new Response(null, { status: 403 })
    throw error
  }
  const id = number((await params).group)
  if (!id || !(await areFilesOpen(staff.userId, id))) {
    return new Response('Type your password on the page of the group first.', { status: 403 })
  }
  const group = await groupById(id)
  if (!group) return new Response(null, { status: 404 })

  const search = new URL(request.url).searchParams
  if (search.has('one')) {
    const one = await finishedOne(staff.userId, id, number(search.get('one')) ?? 0)
    if (!one) return new Response(null, { status: 404 })
    const pdf = await readCertificate(one.path)
    if (search.get('as') !== 'draft') {
      return answer(new Uint8Array(pdf), 'application/pdf', nameOf(one))
    }
    const name = nameOf(one).replace(/pdf$/, 'eml')
    return answer(draftWith(group, one, pdf), 'message/rfc822', name)
  }

  const people = await finishedOfGroup(staff.userId, id)
  if (!people.length) return new Response(null, { status: 404 })
  const name = fileName(`Certificates ${group.title} ${group.label} ${group.date}`)
  return answer(
    Readable.toWeb(Readable.from(zip(filesOf(people)))) as ReadableStream,
    'application/zip',
    `${name}.zip`,
  )
}
