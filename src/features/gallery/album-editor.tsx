'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Button, ButtonLink } from '@/components/button'
import { Checkbox, Switch } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { EmptyBox } from '@/components/dashboard/empty-box'
import { PageHead } from '@/components/dashboard/page-head'
import { Dialog } from '@/components/dialog'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard } from '@/components/leave-guard'
import { Menu } from '@/components/menu'
import { useToast } from '@/components/toast'
import { EventHead } from '@/features/events/event-head'
import { albumSteps } from '@/features/tour/steps/albums'
import type { FormValues } from '@/lib/form-values'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { useEditing } from '@/lib/use-editing'
import { createAlbum, saveAlbum, trashAlbum } from './actions'
import { AlbumPhotos, type AlbumPhoto } from './album-photos'
import { AlbumUpload } from './album-upload'

type Words = { title: string; summary: string; heldOn: string; show: boolean; agreed: boolean }
const names: Record<keyof Words, string> = {
  title: 'Name',
  summary: 'One sentence',
  heldOn: 'Day',
  show: 'Show in the gallery',
  agreed: 'People in the photos are fine with it',
}

const readWords = (day: string) => (typed: FormValues) => ({
  title: String(typed.title ?? ''),
  summary: String(typed.summary ?? ''),
  heldOn: String(typed.heldOn ?? day),
  show: Boolean(typed.show),
  agreed: Boolean(typed.agreed),
})

export type EditedAlbum = {
  /** Null until an event has its first photo or its first save. */
  id: number | null
  version: number
  slug: string
  isPublished: boolean
  words: Words
  photos: AlbumPhoto[]
  /** "3 January 2027", when somebody said last that the people agreed. */
  agreedOn: string | null
}

/** Everything about one album, for a page of an event or a page of its own. */
export function AlbumEditor({
  album,
  event,
  title,
  text,
}: {
  album: EditedAlbum
  /** With an event the day is the day of the event. */
  event?: number
  title: string
  text: string
}) {
  const { id, slug, version, isPublished, words, photos, agreedOn } = album
  const say = useToast()
  const router = useRouter()
  const [saved, setSaved] = useState<FormValues | null>(null)
  const [asksTrash, setAsksTrash] = useState(false)
  const { round, values, both, form, save } = useEditing<Words>({
    loaded: words,
    version,
    read: readWords(words.heldOn),
  })
  const [shows, setShows] = useState(words.show)
  const trash = useAction(trashAlbum, () => {
    setAsksTrash(false)
    say({ message: 'The album is in the trash' })
    router.push('/dashboard/albums')
  })
  const waiting = photos.filter(({ waits }) => waits).length

  const send = (typed: FormValues) =>
    save(typed, async (mine, version) => {
      const made = id === null ? await createAlbum({ event: event! }) : null
      if (made?.ok === false) return made
      const answer = await saveAlbum({
        id: made?.data.id ?? id!,
        version,
        ...mine,
        photos: photos.map(({ id }) => id),
      })
      if (answer.ok && answer.data.saved) setSaved(typed)
      return answer
    })

  const buttons = (
    <>
      {isPublished && (
        <ButtonLink
          href={`/gallery/${slug}` as Route}
          prefetch={false}
          variant="secondary"
          size="md"
        >
          See the album
        </ButtonLink>
      )}
      <SubmitButton size="md">{shows && !isPublished ? 'Publish' : 'Save'}</SubmitButton>
      {id !== null && (
        <Menu
          label="More"
          variant="secondary"
          items={[
            {
              label: 'Move to trash',
              icon: 'delete',
              danger: true,
              onSelect: () => setAsksTrash(true),
            },
          ]}
        />
      )}
    </>
  )

  return (
    <>
      <Form
        key={round}
        action={send}
        onDone={({ saved, current }) => {
          if (!saved) return
          const isNew = current.show && !isPublished
          say({ message: isNew ? 'Published. It is in the gallery now.' : 'Saved' })
        }}
        className="gap-5 tablet:gap-6 desktop:gap-8"
      >
        <LeaveGuard saved={saved} hasMore={both !== null} />
        {event ? (
          <EventHead id={event} title={title} text={text} current="photos" tour={albumSteps}>
            {buttons}
          </EventHead>
        ) : (
          <PageHead title={title} text={text} tour={albumSteps}>
            {buttons}
          </PageHead>
        )}
        {both && (
          <EditedTogether
            parts={both.map((part) => names[part])}
            theirs={
              (event ? `/dashboard/events/${event}/photos` : `/dashboard/albums/${id}`) as Route
            }
          />
        )}
        <div
          ref={form}
          className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]"
        >
          <div className="grid grid-cols-1 gap-6">
            <AlbumUpload album={id} event={event} />
            {id !== null && photos.length > 0 ? (
              <AlbumPhotos album={id} photos={photos} isPublished={isPublished} />
            ) : (
              <EmptyBox
                title="No photos yet"
                text="Nobody outside sees a photo until you say that the people in it agreed."
              />
            )}
          </div>
          <Box title="Album" data-tour="album-agreed">
            <Field label="Name" name="title" defaultValue={values.title} maxLength={120} required />
            <TextArea
              label="One sentence"
              name="summary"
              rows={2}
              defaultValue={values.summary}
              maxLength={200}
            />
            {!event && (
              <Field label="Day" name="heldOn" type="date" defaultValue={values.heldOn} required />
            )}
            <Switch
              label="Show in the gallery"
              name="show"
              defaultChecked={values.show}
              onChange={({ target }) => setShows(target.checked)}
            />
            {isPublished && waiting > 0 && (
              <Alert
                tone="warning"
                title={`${amount(waiting, 'new photo is', 'new photos are')} hidden`}
              >
                Ask the people in them. Then tick the box and save.
              </Alert>
            )}
            <Checkbox
              // New photos need a new yes.
              key={waiting > 0 ? 'waits' : 'agreed'}
              label="People in the photos are fine with it"
              name="agreed"
              defaultChecked={values.agreed && waiting === 0}
              hint={agreedOn ? `Last confirmed on ${agreedOn}.` : 'Ask them before you tick this.'}
            />
            <p className="type-body-sm text-muted">Location data is removed from every photo.</p>
          </Box>
        </div>
      </Form>
      <Dialog
        open={asksTrash}
        onClose={() => setAsksTrash(false)}
        title="Move this album to the trash?"
        actions={
          <>
            <Button variant="secondary" onClick={() => setAsksTrash(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={trash.pending} onClick={() => trash.run({ id: id! })}>
              Move to trash
            </Button>
          </>
        }
      >
        <p className="text-muted">
          It leaves the gallery at once. After 30 days its photos are deleted for good. Until then
          you can bring it back.
        </p>
        {trash.message && <Alert tone="danger" title={trash.message} live />}
      </Dialog>
    </>
  )
}
