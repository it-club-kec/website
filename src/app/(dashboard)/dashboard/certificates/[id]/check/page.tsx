import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { groupPage, groupPart } from '@/features/certificates/addresses'
import { CheckStep } from '@/features/certificates/check-step'
import { isDraft, kinds } from '@/features/certificates/group'
import { dayWords, daysUntilSent } from '@/features/certificates/mail-day'
import {
  groupOr404,
  hashOf,
  mailDay,
  peopleOfGroup,
  signers,
  testAddresses,
} from '@/features/certificates/queries'
import { dailyEmails } from '@/lib/email/send'
import { StepHead } from '@/features/certificates/step-head'
import { designs } from '@/lib/certificates/designs'
import { amount } from '@/lib/time'
import { adminOnly, isAllowed } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Check and send certificates' }
export const instant = false

export default staffPage<PageProps<'/dashboard/certificates/[id]/check'>>(
  { right: 'certificates' },
  async ({ params, staff }) => {
    const group = await groupOr404(params)
    if (!isDraft(group)) redirect(groupPage(group))
    // The hash first: a change after it makes the approval fail, one before it is on this page.
    const hash = await hashOf(group.id)
    const [everybody, known, all, day] = await Promise.all([
      peopleOfGroup(group.id),
      testAddresses(),
      signers(),
      mailDay(),
    ])
    const chosen = group.signatures.flatMap((id) => all.find((one) => one.id === id) ?? [])
    const people = everybody.filter(({ status }) => status === 'draft')
    if (!people.length) redirect(groupPart(group.id, 'people'))
    // Names from a sign-up can have such letters, and one hole on a signed paper is too many.
    if (people.some(({ missing }) => missing.length)) redirect(groupPart(group.id, 'people'))
    const withEmail = people.filter(({ email }) => email).length
    const signed = chosen.length
    const facts: [string, string][] = [
      ['Sending', amount(withEmail, 'certificate')],
      ...(withEmail < people.length
        ? ([['Without email', `${people.length - withEmail}, to download`]] as [string, string][])
        : []),
      [group.kind === 'event' ? 'Event' : kinds[group.kind], group.title],
      ['Template', designs[group.design].name],
      ['Signatures', signed ? `${signed}, waiting for approval` : 'None chosen yet'],
      ['IDs', `${amount(people.length, 'new one')}, never used before`],
    ]
    const { id, version, subject, message, isTested, isAccepted } = group
    return (
      <>
        <StepHead step={4} text="Read it once more. Nothing has been sent yet." />
        <CheckStep
          group={{ id, version, subject, message, isTested, isAccepted }}
          facts={facts}
          people={people.map(({ id, name }) => ({ id, name }))}
          canApprove={isAllowed(staff, adminOnly)}
          approval={{
            group: id,
            hash,
            title: group.title,
            signers: chosen.map(({ name }) => name),
            people: people.length,
            withEmail,
            lastDay: dayWords(daysUntilSent(day, dailyEmails, withEmail), Date.now()),
          }}
          addresses={known.length ? known.slice(-5) : [staff.email]}
        />
      </>
    )
  },
)
