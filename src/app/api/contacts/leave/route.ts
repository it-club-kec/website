import { z } from 'zod'
import { adminDb } from '@/lib/db/admin'
import { isLinkCode, leaveContactsLink, siteLink } from '@/lib/links'
import { logProblem } from '@/lib/log'

const input = z.strictObject({ id: z.uuid(), code: z.string().max(100) })

function person(request: Request) {
  const { id, code } = Object.fromEntries(new URL(request.url).searchParams)
  const { data } = input.safeParse({ id, code })
  return data && isLinkCode('leave-contacts', { id: data.id, version: 1 }, data.code)
    ? data.id
    : null
}

/** The button "Unsubscribe" of a mail program (RFC 8058). It cannot do a human check, and nobody can guess the code. */
export async function POST(request: Request) {
  const id = person(request)
  if (!id) return new Response('This link does not work.', { status: 400 })
  const { error } = await adminDb.rpc('contact_leave', { p_person: id })
  if (!error) return new Response('You left the list.')
  logProblem('contacts.leave', { code: error.code })
  return new Response('Try again later.', { status: 500 })
}

/** Some mail programs open the address instead. A link alone changes nothing, so it leads to the page with the button. */
export function GET(request: Request) {
  const id = person(request)
  return new Response(null, {
    status: 303,
    headers: {
      Location: id ? leaveContactsLink(id) : siteLink('/news/leave'),
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
    },
  })
}
