'use client'

import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { ButtonLink, IconButton } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { type FormValues, formValues } from '@/lib/form-values'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { acceptTest, sendTest } from './actions'
import { groupPart, pictureAddress } from './addresses'
import { type Approval, ApproveButton } from './approve-dialog'
import { Facts } from './facts'
import { PaperPicture } from './paper-picture'
import { blanks } from '@/lib/certificates/words'

type Group = {
  id: number
  version: number
  subject: string
  message: string
  isTested: boolean
  isAccepted: boolean
}

export function CheckStep({
  group,
  facts,
  people,
  addresses,
  approval,
  canApprove,
}: {
  group: Group
  facts: [string, string][]
  people: { id: number; name: string }[]
  /** Where tests went before. */
  addresses: string[]
  approval: Approval
  canApprove: boolean
}) {
  const { id, version } = group
  const place = useRef<HTMLDivElement>(null)
  const [isChanged, setIsChanged] = useState(false)
  const [result, setResult] = useState<{ sent: number; failed: string[] } | null>(null)
  const [isTakenBack, setIsTakenBack] = useState(false)
  const accept = useAction(acceptTest)

  function look() {
    const form = place.current?.closest('form')
    if (!form) return
    const { subject, message } = formValues(form)
    setIsChanged(subject !== group.subject || message !== group.message)
  }
  // After a test the saved words are the typed ones.
  useEffect(look, [group.subject, group.message])

  const isTested = group.isTested && !isChanged
  const isAccepted = isTested && group.isAccepted
  const isReady = isAccepted && !isTakenBack

  return (
    <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
      <div className="grid grid-cols-1 gap-6">
        <Box title="This group">
          <Facts facts={facts} />
        </Box>
        <Form
          action={({ subject, message, to }: FormValues) =>
            sendTest({
              group: id,
              version,
              subject: String(subject),
              message: String(message),
              to: String(to),
            })
          }
          onDone={setResult}
        >
          <div ref={place} onChange={look} className="grid grid-cols-1 gap-6">
            <Box title="The email" data-tour="certificate-email">
              <Field
                label="Subject"
                name="subject"
                defaultValue={group.subject}
                maxLength={120}
                required
              />
              <TextArea
                label="Message"
                name="message"
                defaultValue={group.message}
                rows={5}
                maxLength={2000}
                hint={`${blanks.name} and ${blanks.number} change for each person.`}
                required
              />
            </Box>
            <Box title="Test it first" data-tour="certificate-test">
              <Field
                label="Send the test to"
                name="to"
                defaultValue={addresses.join(', ')}
                hint="Your own address and a second one. We remember them for the next time."
                inputMode="email"
                autoCapitalize="none"
                spellCheck={false}
                required
              />
              <SubmitButton variant="secondary" size="md" className="justify-self-start">
                Send the test
              </SubmitButton>
              <div role="status" className="grid gap-4 empty:hidden">
                {isTested && result && (
                  <p className="type-body-sm text-muted">
                    Sent to {amount(result.sent, 'address', 'addresses')}. Open the email and the
                    PDF in it.
                  </p>
                )}
                {isTested && !result && (
                  <p className="type-body-sm text-muted">A test of this version was sent.</p>
                )}
                {!isTested && group.isTested && (
                  <p className="type-body-sm text-muted">The words changed. Send a new test.</p>
                )}
                {result && result.failed.length > 0 && (
                  <Alert tone="warning" title="Some tests did not go out">
                    {result.failed.join(', ')}
                  </Alert>
                )}
              </div>
              {accept.message && <Alert tone="danger" title={accept.message} live />}
              <Checkbox
                name="right"
                key={`${version}-${isAccepted}`}
                label="The test looks right. Everybody can get theirs."
                disabled={!isTested || accept.pending}
                defaultChecked={isAccepted}
                onChange={({ target }) => {
                  setIsTakenBack(!target.checked)
                  if (target.checked && !isAccepted) accept.run({ group: id, version })
                }}
              />
            </Box>
          </div>
        </Form>
        <div data-tour="certificate-approval" className="grid grid-cols-1 gap-6">
          <div className="flex flex-col-reverse gap-3 tablet:flex-row tablet:items-center">
            <ButtonLink href={groupPart(id, 'people')} variant="secondary">
              Back
            </ButtonLink>
            {canApprove && (
              <ApproveButton approval={approval} disabled={!isReady || !approval.signers.length} />
            )}
          </div>
          {!canApprove && (
            <Alert title="An admin approves this group">
              Signatures need the password of an admin. Tell one of them when the test looks right.
            </Alert>
          )}
        </div>
        {isReady && !approval.signers.length && (
          <Alert tone="warning" title="Choose the signatures first">
            Go back to the details and choose 1 to 3 people who sign.
          </Alert>
        )}
      </div>
      <Look group={id} version={version} people={people} />
    </div>
  )
}

/** One certificate after the other, so a long name is seen before it is printed. */
function Look({
  group,
  version,
  people,
}: {
  group: number
  version: number
  people: { id: number; name: string }[]
}) {
  const [at, setAt] = useState(0)
  const person = people[at]
  if (!person) return null
  return (
    <Box title="Preview" data-tour="certificate-preview">
      <PaperPicture
        key={`${person.id}-${version}`}
        src={pictureAddress({ group, person: person.id })}
        alt={`The certificate of ${person.name}`}
      />
      <div className="flex items-center justify-between gap-3">
        <IconButton
          size="md"
          icon="chevron-left"
          label="The one before"
          disabled={at === 0}
          onClick={() => setAt(at - 1)}
        />
        <p role="status" className="min-w-0 text-center type-body-sm wrap-anywhere">
          {person.name}, {at + 1} of {people.length}
        </p>
        <IconButton
          size="md"
          icon="chevron-right"
          label="The next one"
          disabled={at === people.length - 1}
          onClick={() => setAt(at + 1)}
        />
      </div>
      <p className="type-body-sm text-muted">The test says SAMPLE and has no signatures.</p>
    </Box>
  )
}
