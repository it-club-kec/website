'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { Accordion } from '@/components/accordion'
import { Badge } from '@/components/badge'
import { readText } from '@/components/writer/unread'
import { Writer } from '@/components/writer/writer'
import { Blocks } from '@/components/blocks'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { PageHead } from '@/components/dashboard/page-head'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard, type LeaveAsker } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import { count } from '@/features/dristi/words'
import type { SitePicture } from '@/features/media/picture'
import type { Block } from '@/lib/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'
import { formValues, type FormValues } from '@/lib/form-values'
import { makeSlug } from '@/lib/slug'
import { useEditing } from '@/lib/use-editing'
import { arenaPage } from './addresses'
import { saveChallenge } from './challenge-actions'
import { useChallengeMenu } from './challenge-menu'
import type { ChallengeValues } from './challenge-schema'

const address = '/dristi/ctf/'
const names: Record<keyof ChallengeValues, string> = {
  title: 'title',
  slug: 'link',
  category: 'category',
  points: 'points',
  opens: 'opening',
  closes: 'closing',
  blocks: 'text',
}

const read = (typed: FormValues): ChallengeValues => {
  const text = (name: keyof ChallengeValues) => String(typed[name] ?? '')
  return {
    title: text('title'),
    slug: text('slug').replace(address, ''),
    category: text('category'),
    points: text('points'),
    opens: text('opens'),
    closes: text('closes'),
    blocks: text('blocks') || '[]',
  }
}

type SaveButton = (words: string, publish?: boolean, look?: 'primary' | 'secondary') => ReactNode
type Shared = {
  event: number
  values: ChallengeValues
  pictures: SitePicture[]
  /** Categories that other challenges use, so nobody writes "Crypto" in two ways. */
  categories: string[]
}

/** Next keeps a page that somebody left, so a link to a new challenge starts an empty form. */
export function NewChallengeForm(props: Shared) {
  return <NewChallenge key={useRouter().bfcacheId} {...props} />
}

function NewChallenge({ event, ...shared }: Shared) {
  const router = useRouter()
  return (
    <ChallengeForm
      {...shared}
      event={event}
      hints={[]}
      head={(button) => (
        <PageHead title="New challenge" text="It is a draft until you publish it.">
          {button('Save the draft')}
        </PageHead>
      )}
      onSaved={(id) => router.replace(arenaPage(event, 'challenges', id))}
    />
  )
}

export function EditChallenge({
  challenge,
  ...shared
}: Shared & {
  challenge: {
    id: number
    version: number
    isPublished: boolean
    text: string
    solved: number
    hints: { id: number; body: string }[]
  }
}) {
  const { isPublished, text } = challenge
  const title = shared.values.title
  const guard = useRef<LeaveAsker>(null)
  const menu = useChallengeMenu({ ...challenge, title, event: shared.event, guard })
  return (
    <>
      <ChallengeForm
        {...shared}
        saved={challenge}
        hints={challenge.hints}
        guard={guard}
        head={(button) => (
          <PageHead title={title} text={text}>
            <Badge tone={isPublished ? 'success' : 'warning'} className="self-center">
              {isPublished ? 'Published' : 'Draft'}
            </Badge>
            {button('Save', false, isPublished ? 'primary' : 'secondary')}
            {!isPublished && button('Publish', true)}
            {menu.button}
          </PageHead>
        )}
      />
      {menu.dialogs}
    </>
  )
}

function ChallengeForm({
  event,
  saved: before,
  values: loaded,
  pictures,
  categories,
  hints,
  guard,
  head,
  onSaved,
}: Shared & {
  /** Left out for a new challenge. */
  saved?: { id: number; version: number }
  hints: { id: number; body: string }[]
  guard?: RefObject<LeaveAsker | null>
  head: (button: SaveButton) => ReactNode
  onSaved?: (id: number) => void
}) {
  const say = useToast()
  const isPublishing = useRef(false)
  const [known, setKnown] = useState(pictures)
  const { round, values, both, form, save } = useEditing({
    loaded,
    version: before?.version ?? 0,
    read,
  })

  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  /** The first save opens another page, and words typed until then would not come along. */
  const [isMoving, setIsMoving] = useState(false)
  async function send(typed: FormValues) {
    setIsMoving(!before)
    const answer = await save(typed, async (mine, version) => {
      const answer = await saveChallenge({
        ...mine,
        event,
        ...(before && { id: before.id, version }),
        publish: isPublishing.current,
      })
      if (answer.ok) setKnown(answer.data.pictures)
      return answer
    }).catch((error: unknown) => {
      setIsMoving(false)
      throw error
    })
    if (answer.ok && answer.data.saved) setLastSaved(typed)
    else setIsMoving(false)
    return answer
  }

  const button: SaveButton = (words, publish = false, look = 'primary') => (
    <SubmitButton
      size="md"
      variant={look}
      onClick={() => (isPublishing.current = publish)}
      className="justify-self-start"
    >
      {words}
    </SubmitButton>
  )
  return (
    <Form
      key={round}
      action={send}
      onDone={({ saved, id }) => {
        if (!saved) return
        say({ message: isPublishing.current ? 'Published' : 'Saved' })
        onSaved?.(id)
      }}
      className="gap-5 tablet:gap-6 desktop:gap-8"
    >
      {head(button)}
      {both && before && (
        <EditedTogether
          parts={both.map((part) => names[part])}
          theirs={arenaPage(event, 'challenges', before.id)}
        />
      )}
      <div ref={form} inert={isMoving}>
        <Fields
          values={values}
          pictures={known}
          categories={categories}
          hints={hints}
          isNew={!before}
          save={button(before ? 'Save' : 'Save the draft')}
        />
      </div>
      <LeaveGuard ref={guard} saved={lastSaved} hasMore={both !== null} />
    </Form>
  )
}

function Fields({
  values,
  pictures,
  categories,
  hints,
  isNew,
  save,
}: Omit<Shared, 'event'> & {
  hints: { id: number; body: string }[]
  isNew: boolean
  save: ReactNode
}) {
  const [now, setNow] = useState(values)
  const linkIsMine = useRef(!isNew)

  return (
    <div
      onInput={({ target, currentTarget }) => {
        const form = currentTarget.closest('form')
        if (!form) return
        const { name, value } = target as HTMLInputElement
        if (name === 'slug') linkIsMine.current = value !== ''
        if (name === 'title' && !linkIsMine.current) {
          const link = form.elements.namedItem('slug') as HTMLInputElement
          link.value = address + makeSlug(value)
        }
        setNow(read(formValues(form)))
      }}
      className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]"
    >
      <Box title="Challenge">
        <Field label="Title" name="title" defaultValue={values.title} maxLength={80} required />
        <Field
          label="Link"
          name="slug"
          defaultValue={values.slug && address + values.slug}
          hint={
            isNew
              ? 'It follows the title until you change it.'
              : 'An old link stops working when you change it.'
          }
          maxLength={200}
          autoCapitalize="none"
          spellCheck={false}
          required
        />
        <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
          <Field
            label="Category"
            name="category"
            list="categories"
            defaultValue={values.category}
            hint="A column on the board, like Web."
            autoComplete="off"
            maxLength={40}
            required
          />
          <datalist id="categories">
            {categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
          <Field
            label="Points"
            name="points"
            type="number"
            inputMode="numeric"
            min={1}
            max={10_000}
            defaultValue={values.points}
            hint={isNew ? undefined : 'A change counts only for teams that solve it later.'}
            required
          />
          <Field
            label="Opens"
            name="opens"
            type="datetime-local"
            defaultValue={values.opens}
            hint="Nobody sees it before."
            required
          />
          <Field
            label="Closes"
            name="closes"
            type="datetime-local"
            defaultValue={values.closes}
            hint="After this no flag counts."
            required
          />
        </div>
        <h3 className="type-label-md">What players read</h3>
        <Writer
          label="What players read"
          name="blocks"
          blocks={JSON.parse(values.blocks) as Block[]}
          pictures={pictures}
        />
        {save}
      </Box>
      <Box title="What players see" className="desktop:sticky desktop:top-6">
        <Look values={now} pictures={pictures} hints={hints} />
      </Box>
    </div>
  )
}

function Look({
  values: { title, category, points, blocks },
  pictures,
  hints,
}: {
  values: ChallengeValues
  pictures: SitePicture[]
  hints: { id: number; body: string }[]
}) {
  const shown = readText(blocks).blocks.flatMap((block): ShownBlock[] => {
    if (block.type !== 'image') return [block]
    const picture = pictures.find(({ id }) => id === block.mediaId)
    return picture ? [{ ...block, picture }] : []
  })
  return (
    <div inert className="grid grid-cols-1 justify-items-start gap-4">
      <Badge tone="accent">
        {category || 'Category'}, {count(Number(points) || 0, 'point')}
      </Badge>
      <p className="type-heading-lg wrap-anywhere">{title || 'Title'}</p>
      {shown.length > 0 && (
        <div className="w-full">
          <Blocks blocks={shown} />
        </div>
      )}
      {hints.length > 0 && (
        <div className="w-full">
          {hints.map(({ id, body }, index) => (
            <Accordion key={id} question={`Hint ${index + 1}`}>
              <p className="whitespace-pre-line wrap-anywhere">{body}</p>
            </Accordion>
          ))}
        </div>
      )}
      <p className="type-body-sm text-muted">Next to it stands the field for the flag.</p>
    </div>
  )
}
