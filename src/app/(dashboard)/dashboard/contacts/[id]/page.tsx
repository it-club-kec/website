import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Alert } from '@/components/alert'
import { ButtonLink } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { staffPage } from '@/components/dashboard/staff-page'
import { sources } from '@/features/contacts/contact'
import { PersonForm } from '@/features/contacts/person-form'
import { contactById } from '@/features/contacts/queries'
import { formatDay } from '@/lib/time'

export const metadata: Metadata = { title: 'Contact' }
export const instant = false

type Props = PageProps<'/dashboard/contacts/[id]'>

export default staffPage<Props>({ right: 'contacts' }, async ({ params }) => {
  const { id } = await params
  const person = /^[1-9]\d{0,14}$/.test(id) ? await contactById(Number(id)) : null
  if (!person) notFound()
  const facts = [
    ['How they came', sources[person.source as keyof typeof sources]],
    ['From', person.source_note],
    [person.added_by ? 'Added on' : 'Agreed on', formatDay(person.agreed_at)],
    ['Who says that they agreed', person.added_by ?? 'They did it themselves'],
    [
      'Ticked the box again',
      person.ticked_at && [formatDay(person.ticked_at), person.ticked_note].join(', '),
    ],
    ['Last tick or sign-up', formatDay(person.last_contact_at)],
  ].filter(([, value]) => value)
  return (
    <>
      <PageHead title={person.name} text={person.email}>
        <ButtonLink href="/dashboard/contacts" variant="secondary" size="md">
          All contacts
        </ButtonLink>
      </PageHead>
      {person.is_blocked && (
        <Alert tone="warning" title="No email reaches this address">
          An earlier one came back or was marked as spam, so we send nothing more.
        </Alert>
      )}
      <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[14fr_9fr]">
        <Box title="Details">
          <PersonForm person={person} />
        </Box>
        <Box title="How they came to the list">
          <dl className="grid grid-cols-1 gap-4">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="type-body-sm text-muted">{label}</dt>
                <dd className="wrap-anywhere">{value}</dd>
              </div>
            ))}
          </dl>
        </Box>
      </div>
    </>
  )
})
