'use client'

import { useEffect, useState } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { useAction } from '@/lib/use-action'
import {
  describePicture,
  pictureUses,
  removePicture,
  restorePicture,
  trashPicture,
} from './actions'
import type { MediaCard, PictureUse } from './picture'

const kinds: Record<string, string> = {
  guide: 'Guide',
  article: 'Article',
  event: 'Event',
  page: 'Page',
  challenge: 'Challenge',
  person: 'Team',
  album: 'Album',
  home: 'Home',
}

export function PictureDetails({
  card,
  open,
  onClose,
}: {
  card: MediaCard
  open: boolean
  onClose: () => void
}) {
  return (
    <Dialog open={open} onClose={onClose} title={card.goneOn ? 'Picture in the trash' : 'Picture'}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={card.src}
        alt={card.alt}
        width={card.width}
        height={card.height}
        className="max-h-[50dvh] w-full bg-subtle object-contain"
      />
      {card.goneOn ? (
        <InTrash card={card} onClose={onClose} />
      ) : (
        <InUse card={card} onClose={onClose} />
      )}
    </Dialog>
  )
}

function InUse({ card, onClose }: { card: MediaCard; onClose: () => void }) {
  const say = useToast()
  const { id, version, alt, isMine } = card
  const back = useAction(restorePicture, () => say({ message: 'The picture is back' }))
  const trash = useAction(trashPicture, () => {
    onClose()
    say({
      message: 'Moved to trash for 30 days',
      action: { label: 'Undo', onPress: () => back.run({ id }) },
    })
  })
  const uses = (
    <Uses id={id}>
      {isMine && (
        <>
          <p className="type-body-sm text-muted">
            Whoever has the address of the picture can open it until it is deleted for good.
          </p>
          <Button
            variant="secondary"
            size="md"
            icon="delete"
            loading={trash.pending}
            onClick={() => trash.run({ id })}
            className="justify-self-start"
          >
            Move to trash
          </Button>
        </>
      )}
    </Uses>
  )
  if (!isMine) {
    return (
      <>
        <p className="wrap-anywhere">{alt}</p>
        {uses}
        <p className="type-body-sm text-muted">
          Only the person who uploaded it or an admin can change it.
        </p>
      </>
    )
  }
  return (
    <>
      <Form
        action={describePicture}
        extra={{ id, version }}
        onDone={() => {
          onClose()
          say({ message: 'Saved' })
        }}
        actions={<SubmitButton>Save the description</SubmitButton>}
      >
        <Field
          label="What does it show?"
          name="alt"
          hint="For people who cannot see it. It changes everywhere the picture is used."
          defaultValue={alt}
          maxLength={300}
          required
        />
      </Form>
      {uses}
      {trash.message && <Alert tone="danger" title={trash.message} live />}
    </>
  )
}

/** Nobody can move a picture to the trash before they saw where it will be missing. */
function Uses({ id, children }: { id: number; children: React.ReactNode }) {
  const [uses, setUses] = useState<PictureUse[] | null>(null)
  const { run, message } = useAction(pictureUses, setUses)
  useEffect(() => {
    run({ id })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each opened picture
  }, [id])
  if (message) return <Alert tone="danger" title={message} live />
  if (!uses) return <p className="text-muted">Looking where it is used…</p>
  return (
    <div className="grid grid-cols-1 gap-3 border-t border-default pt-6">
      <h3 className="type-heading-sm">
        {uses.length > 0 ? 'It is used here' : 'It is not used anywhere'}
      </h3>
      {uses.length > 0 && (
        <ul className="grid gap-2">
          {uses.map(({ kind, title, isPublic }, index) => (
            <li key={index} className="flex flex-wrap items-center gap-2 wrap-anywhere">
              <Badge>{kinds[kind] ?? kind}</Badge>
              {title ?? 'A draft of someone else'}
              {title && !isPublic && <span className="text-muted">(draft)</span>}
            </li>
          ))}
        </ul>
      )}
      {uses.length > 0 && children && (
        <p className="type-body-sm text-muted">
          In the trash it is missing there. A cover shows its drawing again.
        </p>
      )}
      {children}
    </div>
  )
}

function InTrash({ card, onClose }: { card: MediaCard; onClose: () => void }) {
  const say = useToast()
  const [isSure, setIsSure] = useState(false)
  const done = (message: string) => () => {
    onClose()
    say({ message })
  }
  const restore = useAction(restorePicture, done('The picture is back'))
  const remove = useAction(removePicture, done('Deleted for good'))
  const problem = restore.message ?? remove.message
  return (
    <>
      <p className="wrap-anywhere">{card.alt}</p>
      <p className="text-muted">
        {isSure
          ? 'The picture and its files are deleted now. Nobody can bring them back.'
          : `It is deleted for good on ${card.goneOn}. Until then you can bring it back.`}
      </p>
      {problem && <Alert tone="danger" title={problem} live />}
      {isSure ? (
        <div className="flex flex-wrap justify-end gap-3">
          <Button size="md" variant="secondary" onClick={() => setIsSure(false)}>
            Keep it
          </Button>
          <Button
            size="md"
            variant="danger"
            loading={remove.pending}
            onClick={() => remove.run({ id: card.id })}
          >
            Delete for good
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap justify-end gap-3">
          <Button size="md" variant="secondary" onClick={() => setIsSure(true)}>
            Delete now
          </Button>
          <Button size="md" loading={restore.pending} onClick={() => restore.run({ id: card.id })}>
            Bring back
          </Button>
        </div>
      )}
    </>
  )
}
