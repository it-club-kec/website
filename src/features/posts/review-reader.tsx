'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { toDraft } from '@/lib/drafts'
import { Blocks } from '@/components/blocks'
import { Button, IconLink } from '@/components/button'
import { CardPicture } from '@/components/cards/card'
import { Box } from '@/components/dashboard/box'
import { PageHead } from '@/components/dashboard/page-head'
import { Dialog } from '@/components/dialog'
import { TextArea } from '@/components/field'
import { Icon } from '@/components/icon'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import { writingSteps } from '@/features/tour/steps/writing'
import type { Block } from '@/lib/blocks'
import type { ShownBlock } from '@/lib/blocks-shown'
import { cx } from '@/lib/cx'
import type { Picture } from '@/lib/picture'
import type { ActionResult } from '@/lib/action-result'
import { amount, formatMoment } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { publishPost } from './actions'
import { Check } from './checks'
import { kindWords, type PostState } from './draft'
import { NoteForm, type NoteWords } from './note-form'
import type { PostKind } from './post'
import {
  isOpen,
  openFixes,
  reviewLooks,
  reviewState,
  sortNotes,
  wordsIn,
  type Note,
} from './review'
import { addNote, askForChanges, changeNote, removeNote } from './review-actions'
import { ReviewNote } from './review-note'

type ReviewedPost = {
  id: number
  kind: PostKind
  version: number
  state: PostState
  isSecond: boolean
  /** Who wrote it, and when it was sent. */
  text: string
  isLive: boolean
  title: string
  summary: string
  blocks: ShownBlock[]
  address: string
  theme: string
  /** For guides. */
  level: string | null
  cover: Picture
  /** What every picture shows, by its ID. */
  pictures: Record<string, string>
  checks: { words: boolean; cover: boolean; pictures: boolean }
}

type OpenForm = { block: Block | null; typed?: NoteWords }

/** Somebody else did something to the article, so the page has to load again. */
const isNews = (problem: Extract<ActionResult<unknown>, { ok: false }>['problem']) =>
  problem === 'changed' || problem === 'refused'

const list = '/dashboard/review' as Route
const wholeArticle = 'whole'

/** Everything that gets public. The rest is only about the review. */
const readable = (post: ReviewedPost) =>
  JSON.stringify({ ...post, version: 0, state: '', text: '', isSecond: false, isLive: false })

/** As the database keeps it, without the file of a picture. */
function asStored(block: ShownBlock): Block {
  if (block.type !== 'image') return block
  const stored: Block & { picture?: Picture } = { ...block }
  delete stored.picture
  return stored
}

function countWords(notes: Note[]) {
  const of = (kind: Note['kind']) => notes.filter((note) => note.kind === kind).length
  const parts = [
    of('fix') && `${of('fix')} to fix`,
    of('idea') && amount(of('idea'), 'idea'),
    of('great') && amount(of('great'), 'great part'),
  ].filter(Boolean)
  return parts.length > 0
    ? `${parts.join(', ')}.`
    : 'None yet. Notes stand under the block they are about.'
}

export function ReviewReader({
  post: newest,
  notes,
  asked,
}: {
  post: ReviewedPost
  notes: Note[]
  asked: { by: string; words: string; at: string } | null
}) {
  const say = useToast()
  const { push, refresh } = useRouter()
  // What stands on the screen never changes by itself: the buttons are about what was read.
  const [post, setPost] = useState(newest)
  const { id, kind, version } = post
  const { state } = newest
  // A new description of a picture makes no new version of the post.
  const isOld = readable(newest) !== readable(post)
  if (!isOld && newest.version !== version) setPost(newest)
  const { one } = kindWords[kind]
  const isWaiting = state === 'in_review'

  const [words, setWords] = useState('')
  /** Open forms by the number of their block or their note. What is typed lives here, so a form can move. */
  const [open, setOpen] = useState<ReadonlyMap<string, OpenForm>>(new Map())
  const [asksToPublish, setAsksToPublish] = useState(false)
  const main = useRef<HTMLDivElement>(null)
  const focusNext = useRef<string | null>(null)

  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    main.current?.querySelector<HTMLElement>(`[data-add="${target}"]`)?.focus()
  })

  const work = useAction(
    (send: () => ReturnType<typeof publishPost>) => send(),
    undefined,
    ({ problem }) => isNews(problem) && refresh(),
  )
  const finish = (send: () => ReturnType<typeof publishPost>, done: string) =>
    work.run(async () => {
      const answer = await send()
      if (answer.ok) {
        say({ message: done })
        push(list)
      }
      return answer
    })

  /** Leaves for the open note first, because sending closes the page and its words would be lost. */
  const afterNotes = (send: () => void) => {
    const unsaved = [...open.values()].flatMap(({ typed }) => typed?.words.trim() || [])
    if (unsaved.length === 0) return send()
    const fields = main.current?.querySelectorAll<HTMLTextAreaElement>('textarea[name="words"]')
    ;[...(fields ?? [])].find(({ value }) => unsaved.includes(value.trim()))?.focus()
    say({ message: 'Save or remove your open note first' })
  }

  const fixes = openFixes(notes)
  const publish = () => {
    setAsksToPublish(false)
    finish(
      () => publishPost({ id, version, openFixes: fixes, pictures: post.pictures }),
      'Published. It is on the site now.',
    )
  }
  const ask = () =>
    finish(() => askForChanges({ id, version, words }), 'Sent back. The writer gets an email.')

  const close = (key: string, place: string) => {
    setOpen((now) => new Map([...now].filter(([one]) => one !== key)))
    focusNext.current = place
  }
  const openForm = (key: string, block: Block | null) =>
    setOpen((now) => new Map(now).set(key, { block }))
  const hasTyped = (key: string) => open.get(key)?.typed !== undefined
  const form = (key: string, place: string, block: Block | null, note?: Note) => (
    <NoteForm
      key={key}
      note={note}
      now={block && wordsIn(toDraft(block))}
      typed={open.get(key)?.typed}
      canSave={note ? note.canChange : isWaiting}
      onTyping={(typed) => setOpen((now) => new Map(now).set(key, { block, typed }))}
      onSave={async (typed) => {
        const answer = note
          ? await changeNote({ id: note.id, ...typed })
          : await addNote({ id, version, block, ...typed })
        if (!answer.ok && isNews(answer.problem)) refresh()
        return answer
      }}
      onClose={() => close(key, place)}
    />
  )

  const remove = (note: Note, place: string) =>
    removeNote({ id: note.id }).then(
      (answer) => {
        if (!answer.ok) return say({ message: answer.message })
        focusNext.current = place
        const { kind, words, better, block } = note
        say({
          message: 'Note removed',
          action: {
            label: 'Undo',
            onPress: () =>
              void addNote({ id, version, block, kind, words, better }).then(
                (back) => back.ok || say({ message: `The note is not back. ${back.message}` }),
                () => say({ message: 'We could not reach the site. The note is not back.' }),
              ),
          },
        })
      },
      () => say({ message: 'We could not reach the site. The note is still there.' }),
    )

  const shownNotes = (list: Note[], place: string) =>
    list.map((note) => {
      const key = `note-${note.id}`
      if (open.has(key) && (note.canChange || hasTyped(key)))
        return form(key, place, note.block, note)
      return (
        <ReviewNote key={key} note={note}>
          {note.canChange && (
            <>
              <Button variant="secondary" size="md" onClick={() => openForm(key, note.block)}>
                Change
              </Button>
              <Button variant="ghost" size="md" onClick={() => remove(note, place)}>
                Remove
              </Button>
            </>
          )}
        </ReviewNote>
      )
    })

  const there = new Set(post.blocks.map((block) => block.id))
  const sorted = sortNotes(notes, there)
  const formsOfGone = [...open].filter(
    ([key, { block, typed }]) => typed && block && !key.startsWith('note-') && !there.has(block.id),
  )
  /** `floats`: with a mouse the button lies over the gap below its block, so the article reads as on the site. */
  const place = (key: string, block: Block | null, label: string, floats: boolean) =>
    open.has(key) && (isWaiting || hasTyped(key))
      ? form(key, key, block)
      : isWaiting && (
          <button
            type="button"
            data-add={key}
            onClick={() => openForm(key, block)}
            className={cx(
              'flex min-h-12 w-full items-center gap-2 border border-default bg-surface px-3 text-start text-muted transition-[opacity,border-color] duration-hover hover:border-strong',
              floats &&
                '[@media(hover:hover)]:absolute [@media(hover:hover)]:inset-x-0 [@media(hover:hover)]:top-full [@media(hover:hover)]:z-1 [@media(hover:hover)]:pointer-events-none [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/block:pointer-events-auto [@media(hover:hover)]:group-focus-within/block:pointer-events-auto [@media(hover:hover)]:group-hover/block:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 [@media(hover:hover)]:group-focus-within/block:opacity-100',
            )}
          >
            <Icon name="add" />
            {label}
          </button>
        )

  const isTyping = [...open.values()].some(({ typed }) => typed)
  const stage = reviewLooks[reviewState(state, newest.isSecond)]
  const facts = [
    ['Link', post.address],
    ['Theme', post.theme],
    ...(post.level ? [['How hard it is', post.level]] : []),
    ...(post.cover.alt ? [['What the cover shows', post.cover.alt]] : []),
  ]
  return (
    <>
      <PageHead
        title={`Read ${one === 'article' ? 'an article' : 'a guide'}`}
        text={newest.text}
        tour={isWaiting ? writingSteps.review : undefined}
      >
        <Badge tone={stage.tone} className="self-center">
          {stage.label}
        </Badge>
        <IconLink
          href={`${kindWords[kind].staffPath}/${id}` as Route}
          prefetch={false}
          icon="edit"
          label="Correct something yourself"
          variant="ghost"
          size="md"
        />
        {isWaiting && (
          <Button
            variant="secondary"
            size="md"
            loading={work.pending}
            onClick={() => afterNotes(ask)}
          >
            Ask for changes
          </Button>
        )}
        {(isWaiting || state === 'changes') && (
          <Button
            size="md"
            loading={work.pending}
            onClick={() => afterNotes(() => (fixes > 0 ? setAsksToPublish(true) : publish()))}
          >
            Publish
          </Button>
        )}
      </PageHead>

      {isOld ? (
        <Alert tone="warning" title={`This ${one} was changed while you were reading`} live>
          <p>You still see the words you opened. Your notes stay.</p>
          <Button
            variant="secondary"
            size="md"
            className="mt-3"
            onClick={() => {
              setPost(newest)
              main.current?.focus()
            }}
          >
            Read the new version
          </Button>
        </Alert>
      ) : (
        work.message && <Alert tone="danger" title={work.message} live />
      )}
      {state === 'changes' && (
        <Alert title="The writer is working on it">
          It comes back to Waiting when they send it again.
        </Alert>
      )}
      {state === 'draft' && (
        <Alert title="This is a draft">
          The writer did not send it, or took it back. You can add notes once they send it.
        </Alert>
      )}

      <div className="flex flex-col gap-4 tablet:gap-6 desktop:flex-row desktop:items-start">
        <div
          ref={main}
          tabIndex={-1}
          data-tour="review-text"
          className="min-w-0 border border-default bg-surface p-[min(1rem,4vw)] outline-none tablet:p-8 desktop:grow desktop:basis-0 desktop:p-16"
        >
          <div className="mx-auto grid max-w-190 grid-cols-1 gap-6">
            <div className="grid grid-cols-1 gap-4 wrap-anywhere">
              <h2 className="type-display-lg">{post.title}</h2>
              <p className="type-body-lg text-muted">{post.summary}</p>
            </div>
            {(sorted.gone.length > 0 || formsOfGone.length > 0) && (
              <section aria-label="About a part that is gone" className="grid grid-cols-1 gap-3">
                <h3 className="type-heading-sm">About a part that is gone</h3>
                {shownNotes(sorted.gone, wholeArticle)}
                {formsOfGone.map(([key, { block }]) => form(key, wholeArticle, block))}
              </section>
            )}
            <div className="grid grid-cols-1 gap-3 empty:hidden">
              {shownNotes(sorted.whole, wholeArticle)}
              {place(wholeArticle, null, `Add a note to the whole ${one}`, false)}
            </div>
            <Blocks
              blocks={post.blocks}
              steps={kind === 'guide'}
              under={(shown) => {
                const block = asStored(shown)
                const key = String(block.id)
                return (
                  <div className="mt-3 grid grid-cols-1 gap-3 empty:hidden">
                    {shown.type === 'image' && (
                      <p className="type-body-sm text-muted">
                        For people who cannot see it: {shown.picture.alt || 'nothing yet'}
                      </p>
                    )}
                    {shownNotes(sorted.at(block.id), key)}
                    {place(key, block, 'Add a note to this block', true)}
                  </div>
                )
              }}
            />
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4 tablet:gap-6 desktop:w-80 desktop:shrink-0">
          <Box title="Your notes" data-tour="review-words">
            <p className="type-body-sm text-muted">
              {countWords(notes.filter((note) => isOpen(note) || note.canChange))}
            </p>
            {asked?.words && (
              <p className="type-body-sm wrap-anywhere">
                <span className="text-muted">
                  {asked.by || 'A reviewer'} wrote on {formatMoment(asked.at)}:
                </span>{' '}
                {asked.words}
              </p>
            )}
            {(isWaiting || words.trim() || isTyping) && (
              // A form of its own without a button in it, so no key press can send anything.
              <form onSubmit={(event) => event.preventDefault()}>
                <TextArea
                  label="A few words to the writer"
                  name="words"
                  hint={
                    isWaiting
                      ? 'Goes into the email with your notes.'
                      : 'The review is over, so this is not sent. Copy it if you need it.'
                  }
                  maxLength={1000}
                  value={words}
                  onChange={(event) => setWords(event.target.value)}
                />
                <LeaveGuard saved={null} hasMore={isTyping} />
              </form>
            )}
          </Box>
          <Box title="On the site">
            <CardPicture picture={post.cover} sizes="20rem" />
            <dl className="grid gap-3 type-body-md wrap-anywhere [&_dt]:type-body-sm [&_dt]:text-muted">
              {facts.map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </Box>
          {state !== 'published' && (
            <Box title="Before you publish" data-tour="review-checks">
              <ul className="grid gap-3">
                <Check done={post.checks.words}>Title, summary and text</Check>
                <Check done={post.checks.cover}>Cover picked</Check>
                <Check done={post.checks.pictures}>Every image has a description</Check>
              </ul>
            </Box>
          )}
        </div>
      </div>

      <Dialog
        open={asksToPublish}
        onClose={() => setAsksToPublish(false)}
        title={`Publish with ${amount(fixes, 'open note')}?`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setAsksToPublish(false)}>
              Go back
            </Button>
            <Button onClick={publish}>Publish anyway</Button>
          </>
        }
      >
        {`“Fix this” is not done yet: ${notes
          .filter((note) => note.kind === 'fix' && isOpen(note))
          .map((note) => note.words)
          .join(' ')}`}
      </Dialog>
    </>
  )
}
