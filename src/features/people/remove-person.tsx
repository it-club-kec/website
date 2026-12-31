'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Button } from '@/components/button'
import { RadioGroup } from '@/components/choice'
import { Dialog } from '@/components/dialog'
import { Form, SubmitButton } from '@/components/form'
import { TextLink } from '@/components/link'
import { useToast } from '@/components/toast'
import { takeDown } from './staff-actions'

const person = {
  value: 'person',
  label: 'The whole person',
  description: 'Name, photo, quote and links are deleted, in every year.',
}
const photo = {
  value: 'photo',
  label: 'Only the photo',
  description: 'Both versions are deleted. The mascot and the rest stay.',
}

/** At once and for good, because somebody asked for it. It holds a form, so it stands outside of any other. */
export function RemovePerson({
  id,
  name,
  hasPhoto,
  isOld,
  alsoIn,
  open,
  onClose,
}: {
  id: number
  name: string
  hasPhoto: boolean
  /** There can be photos from Media, from before people had a photo of their own. */
  isOld: boolean
  /** What else on the site shows the photo. */
  alsoIn: string[]
  open: boolean
  onClose: () => void
}) {
  const say = useToast()
  const { push } = useRouter()
  const [what, setWhat] = useState(hasPhoto ? 'photo' : 'person')
  return (
    <Dialog open={open} onClose={onClose} title={`Take ${name} off the site?`}>
      <Form
        action={takeDown}
        extra={{ id, what: what as 'photo' | 'person' }}
        onDone={() => {
          onClose()
          say({ message: what === 'photo' ? 'The photo is gone' : `${name} is off the site` })
          if (what === 'person') push('/dashboard/team')
        }}
        actions={
          <>
            <Button variant="secondary" onClick={onClose}>
              Keep
            </Button>
            <SubmitButton variant="danger">Remove now</SubmitButton>
          </>
        }
      >
        {/* Enter on a choice sends a form. This one deletes for good, so only its button does. */}
        <div onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}>
          <RadioGroup
            label="What comes down"
            name="what"
            look="cards"
            value={what}
            onChange={setWhat}
            options={hasPhoto ? [photo, person] : [person]}
          />
        </div>
        <p className="text-muted">
          It leaves our pages at once, and you cannot take this back. A phone or computer that
          already showed the photo can keep its own copy for up to 30 days.
          {hasPhoto && alsoIn.length > 0 && ` The photo also leaves ${alsoIn.join(', ')}.`}
        </p>
        {isOld && (
          <p className="text-muted">
            Older photos stay in Media. Delete them there:{' '}
            <TextLink href="/dashboard/media">open Media</TextLink>.
          </p>
        )}
      </Form>
    </Dialog>
  )
}
