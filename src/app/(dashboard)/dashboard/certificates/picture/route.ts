import type { NextRequest } from 'next/server'
import { certificateOf, pictureOf } from '@/features/certificates/paper'
import { groupById, peopleOfGroup, signers } from '@/features/certificates/queries'
import { ActionProblem } from '@/lib/action-result'
import { requireStaff } from '@/lib/auth/staff'
import { designs, isDesign } from '@/lib/certificates/designs'

const number = (value: string | null) => (value && /^\d{1,15}$/.test(value) ? Number(value) : null)

const examples: Record<string, string> = {
  Workshops: 'Your workshop',
  'Open source': 'Your project',
}

/** `?design=workshop` is an example. `?group=3` is one group, and `&person=9` one certificate in it. */
async function certificateFor(params: URLSearchParams) {
  const design = params.get('design')
  if (design && isDesign(design)) {
    const { group } = designs[design]
    const title = examples[group] ?? 'Your event'
    const sentence = designs[design].usual(title.replace('Y', 'y'))
    const signers = ['President', 'Trainer', 'College'].map((title) => ({ name: 'Name', title }))
    return certificateOf(
      { title, date: '2027-02-14', length: '3 hours', sentence, design },
      signers,
    )
  }
  const group = await groupById(number(params.get('group')) ?? 0)
  if (!group) return null
  const all = await signers()
  const chosen = group.signatures.flatMap((id) => all.find((one) => one.id === id) ?? [])
  const id = number(params.get('person'))
  if (!id) return certificateOf(group, chosen)
  const person = (await peopleOfGroup(group.id)).find((one) => one.id === id)
  return person ? certificateOf(group, chosen, person) : null
}

export async function GET(request: NextRequest) {
  try {
    await requireStaff({ right: 'certificates' })
  } catch (error) {
    if (error instanceof ActionProblem) return new Response(null, { status: 403 })
    throw error
  }
  const certificate = await certificateFor(request.nextUrl.searchParams)
  if (!certificate) return new Response(null, { status: 404 })
  return new Response(await pictureOf(certificate), {
    headers: {
      'Content-Type': 'image/svg+xml',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  })
}
