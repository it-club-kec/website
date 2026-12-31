'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent } from 'react'
import type { CoverKey } from '@/components/art/cover-keys'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { PageHead } from '@/components/dashboard/page-head'
import { Dialog } from '@/components/dialog'
import { Field, Select } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard, type LeaveAsker } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import { readText } from '@/components/writer/unread'
import { Writer, type Front } from '@/components/writer/writer'
import type { SitePicture } from '@/features/media/picture'
import { CoverField } from '@/features/media/picture-field'
import { writingSteps } from '@/features/tour/steps/writing'
import { cx } from '@/lib/cx'
import { formValues, type FormValues } from '@/lib/form-values'
import { makeSlug } from '@/lib/slug'
import { changedKeys } from '@/lib/merge-edits'
import { amount } from '@/lib/time'
import { useEditing } from '@/lib/use-editing'
import { AboutSheet, OpenAbout } from './about-sheet'
import { savePost } from './actions'
import { Check } from './checks'
import {
  kindWords,
  levels,
  savesItself,
  themes,
  type Level,
  type PostState,
  type PostWords,
} from './draft'
import {
  dropCopy,
  holdPage,
  placeOf,
  readCopies,
  timeOf,
  writeCopy,
  type DeviceCopy,
} from './device-copy'
import { useAutosave } from './use-autosave'
import { GrowingField } from './growing-field'
import { levelName, themeName, type PostKind } from './post'
import { PostMenu } from './post-menu'
import { isOpen, openFixes, type Answer, type Note } from './review'
import { answerNote } from './review-actions'
import type { EditedPost } from './staff-queries'
import { StateBadge } from './state-badge'
import { AskedBox, useWriterNotes, type Asked } from './writer-notes'

type Then = 'save' | 'review' | 'publish'

const suggested: Record<PostKind, [CoverKey, ...CoverKey[]]> = {
  guide: ['how-to-color', 'ctf-color', 'website-color', 'security-black'],
  article: ['story-color', 'news-color', 'interview-color', 'opinion-black'],
}

/** For the sentence "You both changed: ...". */
const names: Record<keyof PostWords, string> = {
  title: 'title',
  summary: 'summary',
  slug: 'link',
  theme: 'theme',
  level: 'level',
  coverKey: 'cover',
  coverId: 'cover picture',
  blocks: 'text',
}

/** After somebody else was faster. Nothing of this person is saved yet. */
const movedWords: Record<PostState, string> = {
  draft: 'It is a draft again. Somebody took it back.',
  in_review: 'It waits for a review now.',
  changes: 'A reviewer sent it back while you were writing. Read the notes first.',
  published: 'It was published while you were writing. When you save now, visitors see it at once.',
}

const empty = (kind: PostKind): PostWords => ({
  title: '',
  summary: '',
  slug: '',
  theme: themes[kind][0],
  level: 'all',
  coverKey: suggested[kind][0],
  coverId: '',
  blocks: '[]',
})

/** Why the server cannot take the words yet. Empty while Markdown is still being typed. */
function missingIn(typed: FormValues) {
  const { markdown, why = '' } = readText(String(typed.blocks))
  if (markdown !== undefined) return why
  return String(typed.title).trim() ? null : 'Write a title first.'
}

type EditorProps = {
  kind: PostKind
  /** Null for a new one. */
  post: EditedPost | null
  pictures?: SitePicture[]
  mayPublish: boolean
  isLive: boolean
  savedAgo: string
  /** Who is writing. Their words can wait on this device, and nobody else is offered them. */
  me: string
  /** What reviewers said. Only the author can answer the notes. */
  review?: { notes: Note[]; asked: Asked | null; isAuthor: boolean } | null
}

/** Writes a guide or an article. Next keeps a page that somebody left, so a link starts a new one. */
export function PostEditor(props: EditorProps) {
  return <Editor key={useRouter().bfcacheId} {...props} />
}

function Editor({
  kind,
  post,
  pictures = [],
  mayPublish,
  isLive,
  savedAgo,
  me: whoIsHere,
  review = null,
}: EditorProps) {
  const { one, staffPath } = kindWords[kind]
  /** Stays when somebody else logs in while the page is open. The words are of the first person. */
  const [me] = useState(whoIsHere)
  const say = useToast()
  const { replace } = useRouter()
  const then = useRef<Then>('save')
  const guard = useRef<LeaveAsker>(null)
  const [preview, setPreview] = useState(false)
  const [known, setKnown] = useState(pictures)
  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  const [isMoving, setIsMoving] = useState(false)
  const [first] = useState(() => post?.words ?? empty(kind))
  const { round, values, both, form, save, bring, moved, base } = useEditing({
    loaded: first,
    version: post?.version ?? 0,
    read: (typed) => typed as unknown as PostWords,
  })
  // What the person sees. Somebody else can publish it or send it back at any moment.
  const [state, setState] = useState(post?.state ?? 'draft')
  const [hasMoved, setHasMoved] = useState(false)

  const [answers, setAnswers] = useState<Record<number, Answer>>({})
  const [isAsking, setIsAsking] = useState(false)
  const notes = (review?.notes ?? []).map((note) => ({
    ...note,
    answer: note.answer ?? answers[note.id] ?? null,
  }))
  const answer = (note: Note, how: Answer) => {
    setAnswers((now) => ({ ...now, [note.id]: how }))
    // "Use it" changes the text, so it is saved together with the text.
    if (how === 'used') return
    const undo = (message: string) => {
      setAnswers((now) => {
        const rest = { ...now }
        delete rest[note.id]
        return rest
      })
      say({ message })
    }
    answerNote({ id: note.id, answer: how }).then(
      (reply) => !reply.ok && undo(reply.message),
      () => undo('We could not reach the site. Try again.'),
    )
  }

  /** A new one gets its number with the first save, also when nobody pressed a button. */
  const number = useRef(post?.id ?? null)
  const [isNew, setIsNew] = useState(!post)
  useEffect(() => {
    if (!isNew) document.title = document.title.replace(`New ${one}`, `Edit ${one}`)
  }, [isNew, one])
  const lostFirst = useRef<Parameters<typeof savePost>[0]>(null)
  /** Sends a new one. When the answer got lost, the same words find what the first try made. */
  async function make(input: Parameters<typeof savePost>[0]) {
    const again = lostFirst.current && (await savePost({ ...lostFirst.current, id: null }))
    if (again && !again.ok) return again
    lostFirst.current = input
    const answer = await savePost(
      again ? { ...input, id: again.data.id, version: again.data.version } : input,
    )
    lostFirst.current = null
    return answer
  }

  const store = (typed: FormValues, asked: Then, quiet = false) =>
    save(
      typed,
      async (mine, version) => {
        const input = {
          ...mine,
          id: number.current,
          writer: me,
          version,
          kind,
          quiet,
          then: asked,
          opened: state,
          used: (review?.notes ?? [])
            .filter((note) => note.answer === null && answers[note.id] === 'used')
            .map((note) => note.id),
          openFixes: openFixes(notes),
        }
        const sent = await (number.current === null ? make(input) : savePost(input))
        if (!sent.ok) return sent
        const { words: current, ...data } = sent.data
        number.current = data.id
        setKnown(data.pictures)
        return { ok: true, data: { ...data, current } }
      },
      quiet,
    )

  // ------------------------------------------------ saves by itself, and a copy on this device

  /** The number of this page, for its own copy. */
  const [page] = useState(() => crypto.randomUUID())
  /** What closed pages of this person left here. The first one is shown. */
  const [offers, setOffers] = useState<DeviceCopy[]>([])
  const [isBrought, setIsBrought] = useState(false)
  const place = () => placeOf(me, kind, number.current)
  const look = useEffectEvent(async () => {
    const found = await readCopies(place(), first, page)
    const [news, old] = [true, false].map((isNew) =>
      found.filter(({ words }) => changedKeys(words, base()).length > 0 === isNew),
    )
    old!.forEach(({ name }) => dropCopy(name))
    return news!
  })
  useEffect(() => {
    let isGone = false
    void look().then((found) => !isGone && setOffers(found))
    const leave = holdPage(page)
    return () => {
      isGone = true
      leave()
    }
  }, [page])
  function bringBack(offer: DeviceCopy) {
    const element = form.current?.closest('form')
    if (!element) return
    setIsBrought(true)
    setPreview(false)
    const other = bring(offer.words, offer.base, formValues(element) as unknown as PostWords)
    dropCopy(offer.name)
    const rest = offers.filter((one) => one !== offer)
    if (!other) return setOffers(rest)
    const name = place() + crypto.randomUUID()
    writeCopy(name, other)
    setOffers([{ ...other, name, at: Date.now() }, ...rest])
  }
  const [offer] = offers

  const auto = useAutosave({
    form,
    round,
    isOn: savesItself(state) && !both && !hasMoved,
    startsUnsaved: isBrought || both !== null,
    missing: missingIn,
    keep: (typed) =>
      writeCopy(place() + page, { words: typed as unknown as PostWords, base: base() }),
    drop: () => dropCopy(place() + page),
    async store(typed) {
      const isNew = number.current === null
      const answer = await store(typed, 'save', true)
      if (!answer.ok) return answer
      const { saved, id, state: found } = answer.data
      if (saved) {
        setLastSaved(typed)
        setIsBrought(false)
      } else if (found !== state) {
        setState(found)
        setHasMoved(true)
      }
      if (isNew && saved) {
        dropCopy(placeOf(me, kind, null) + page)
        // Loading the page again finds it. The page itself stays, because somebody is typing.
        window.history.replaceState(null, '', `${staffPath}/${id}`)
        setIsNew(false)
      }
      return answer
    },
  })

  async function send(typed: FormValues) {
    const asked = then.current
    // A new one moves to its own address, and what is typed on the way there would be lost.
    setIsMoving(!post)
    auto.hold()
    const answer = await store(typed, asked).catch((error: unknown) => {
      setIsMoving(false)
      auto.release()
      throw error
    })
    if (answer.ok) {
      setState(answer.data.state)
      setHasMoved(!answer.data.saved && answer.data.state !== state)
    }
    if (!answer.ok || !answer.data.saved) {
      setIsMoving(false)
      if (!answer.ok) auto.release()
      return answer
    }
    if (!post) dropCopy(placeOf(me, kind, null) + page)
    setLastSaved(typed)
    setIsBrought(false)
    auto.release(typed)
    say({
      message: {
        save: isLive ? 'Saved. It is on the site now.' : 'Saved',
        review: 'Sent to review',
        publish: 'Published. It is on the site now.',
      }[asked],
    })
    if (!post) replace(`${staffPath}/${answer.data.id}` as Route)
    return answer
  }

  /** The buttons differ only in what happens after saving. Errors stand on fields, so the preview closes. */
  function press(next: Then) {
    then.current = next
    setPreview(false)
  }

  /** What the last button does besides saving. */
  const last = isLive
    ? null
    : mayPublish
      ? 'publish'
      : state === 'draft' || state === 'changes'
        ? 'review'
        : null
  const lastWords =
    last === 'publish' ? 'Publish' : state === 'changes' ? 'Send again' : 'Send to review'
  /** How many notes to ask about before the last button works. An open idea does not stop anybody from publishing. */
  const toAskAbout = last === 'publish' ? openFixes(notes) : notes.filter(isOpen).length
  const saveWords = !last && isLive ? 'Update the site' : 'Save'
  const [status, spoken] = [auto.status, auto.spoken].map(
    (one) => one && one.words + (one.isMoved ? ` Press “${saveWords}” to see both.` : ''),
  )
  return (
    <Form key={round} action={send}>
      <div
        ref={form}
        inert={isMoving}
        className="grid grid-cols-[minmax(0,1fr)] gap-5 tablet:gap-6 desktop:gap-8"
      >
        <PageHead
          title={`${isNew ? 'New' : 'Edit'} ${one}`}
          text={status ?? (post ? `Saved ${savedAgo}` : 'Nobody sees it until it is published.')}
          tour={writingSteps.editor}
        >
          <StateBadge state={state} />
          <Button variant="secondary" size="md" onClick={() => setPreview(!preview)}>
            {preview ? 'Write' : 'Preview'}
          </Button>
          {last && (
            <SubmitButton size="md" variant="secondary" onClick={() => press('save')}>
              Save
            </SubmitButton>
          )}
          {/* Together, so the three dots never stand alone on a line of their own. */}
          <div className="flex flex-wrap gap-2 tablet:gap-4">
            {last && toAskAbout > 0 ? (
              <Button size="md" onClick={() => setIsAsking(true)}>
                {lastWords}
              </Button>
            ) : (
              <SubmitButton
                size="md"
                variant={last || isLive ? 'primary' : 'secondary'}
                onClick={() => press(last ?? 'save')}
              >
                {last ? lastWords : saveWords}
              </SubmitButton>
            )}
            {post && (
              <PostMenu
                kind={kind}
                mayPublish={mayPublish}
                editor={guard}
                onMoved={(now) => {
                  moved(now.version)
                  setState(now.state)
                  setHasMoved(false)
                }}
                post={{ id: post.id, slug: post.words.slug, title: 'this ' + one, state, isLive }}
              />
            )}
          </div>
        </PageHead>
        <p role="status" className="sr-only">
          {spoken}
        </p>
        {offer && (
          <Alert title="Some of your words are not saved yet">
            <p>This device kept them on {timeOf(offer)}.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="md" onClick={() => bringBack(offer)}>
                Bring them back
              </Button>
              <Button
                size="md"
                variant="secondary"
                onClick={() => {
                  setOffers(offers.slice(1))
                  dropCopy(offer.name)
                }}
              >
                Throw them away
              </Button>
            </div>
          </Alert>
        )}
        {hasMoved && <Alert tone="warning" title={movedWords[state]} live />}
        {both && post && (
          <EditedTogether
            parts={both.map((part) => names[part])}
            theirs={`${staffPath}/${post.id}` as Route}
          />
        )}
        <Fields
          kind={kind}
          words={values}
          pictures={known}
          isNew={!post}
          mayPublish={mayPublish}
          isLive={isLive}
          preview={preview}
          status={status ?? undefined}
          review={review && { ...review, notes }}
          onAnswer={answer}
        />
      </div>
      <Dialog
        open={isAsking}
        onClose={() => setIsAsking(false)}
        title={`${last === 'publish' ? 'Publish' : 'Send it'} with ${amount(toAskAbout, 'open note')}?`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setIsAsking(false)}>
              Go back
            </Button>
            <SubmitButton
              onClick={() => {
                press(last ?? 'save')
                setIsAsking(false)
              }}
            >
              {last === 'publish' ? 'Publish anyway' : 'Send again'}
            </SubmitButton>
          </>
        }
      >
        {last === 'publish'
          ? '“Fix this” is not done yet.'
          : 'That is fine when you see it differently. The reviewer sees which notes are open.'}
      </Dialog>
      <LeaveGuard
        ref={guard}
        saved={lastSaved}
        hasMore={both !== null || isBrought}
        isKept={auto.isKept}
      />
    </Form>
  )
}

function Fields({
  kind,
  words,
  pictures,
  isNew,
  mayPublish,
  isLive,
  preview,
  status,
  review,
  onAnswer,
}: {
  kind: PostKind
  words: PostWords
  pictures: SitePicture[]
  isNew: boolean
  mayPublish: boolean
  isLive: boolean
  preview: boolean
  status?: string
  review: EditorProps['review']
  onAnswer: (note: Note, how: Answer) => void
}) {
  const { one, path } = kindWords[kind]
  const { blocks, markdown } = readText(words.blocks)
  const [title, setTitle] = useState(words.title)
  const [summary, setSummary] = useState(words.summary)
  const [hasBlocks, setHasBlocks] = useState(blocks.length > 0)
  /** Null while it follows the title. */
  const [slug, setSlug] = useState(isNew ? null : words.slug)
  const [theme, setTheme] = useState(words.theme)
  const [level, setLevel] = useState<Level>(words.level)
  const sheet = useId()
  const address = slug ?? makeSlug(title)
  const beside = useWriterNotes({
    notes: review?.notes ?? [],
    canAnswer: review?.isAuthor ?? false,
    onAnswer,
  })
  const hasReview = review && (review.asked !== null || review.notes.length > 0)

  function look({ target }: FormEvent) {
    if (target instanceof HTMLInputElement && target.name === 'blocks') {
      setHasBlocks(target.value !== '[]')
    }
  }

  /** Takes the lines from the top of a Markdown file, and names what it cannot use. */
  function takeFront(next: Front): string[] {
    const wanted = next.theme?.toLowerCase()
    const knownTheme = themes[kind].find((one) => one === wanted)
    const knownLevel = kind === 'guide' && levels.find((one) => one === next.level?.toLowerCase())
    const link = next.link && makeSlug(next.link)
    // A line that is not there says nothing, and an empty one takes the words away.
    if (next.title !== undefined) setTitle(next.title.slice(0, 160))
    if (next.summary !== undefined) setSummary(next.summary.slice(0, 300))
    if (knownTheme) setTheme(knownTheme)
    if (knownLevel) setLevel(knownLevel)
    if (link && link !== address) setSlug(link)
    return [
      ...((next.title?.length ?? 0) > 160 ? ['title, after 160 letters'] : []),
      ...((next.summary?.length ?? 0) > 300 ? ['summary, after 300 letters'] : []),
      ...(next.theme && !knownTheme ? [`theme: ${next.theme}`] : []),
      ...(next.level && !knownLevel ? [`level: ${next.level}`] : []),
    ]
  }
  const front = {
    words: { title, summary, theme, ...(kind === 'guide' && { level }), link: address },
    onWords: takeFront,
  }

  return (
    <div
      onInput={look}
      className="grid grid-cols-1 gap-6 desktop:grid-cols-[minmax(0,1fr)_20rem] desktop:grid-rows-[auto_1fr]"
    >
      {hasReview && (
        <div hidden={preview} data-tour="post-notes" className="desktop:col-start-2">
          <AskedBox notes={review.notes} asked={review.asked} />
        </div>
      )}
      <div
        data-tour={preview ? undefined : 'post-text'}
        className={cx(
          'min-w-0 desktop:col-start-1 desktop:row-span-2 desktop:row-start-1',
          preview && 'border border-default bg-surface p-[min(1.5rem,6.25vw)]',
        )}
      >
        {preview && (
          <div className="mb-6 grid max-w-190 gap-4 border-b border-default pb-6 wrap-anywhere">
            <p className="type-display-lg">{title}</p>
            <p className="type-body-lg text-muted">{summary}</p>
          </div>
        )}
        <div className={preview ? 'w-full max-w-190' : undefined}>
          <Writer
            label={kind === 'guide' ? 'Steps' : 'Text'}
            name="blocks"
            blocks={blocks}
            unread={markdown}
            status={status}
            pictures={pictures}
            steps={kind === 'guide'}
            preview={preview}
            front={front}
            tools={<OpenAbout sheet={sheet} />}
            top={
              <div data-tour="post-start" className="grid grid-cols-1 gap-3">
                <GrowingField
                  label="Title"
                  name="title"
                  look="title"
                  maxLength={160}
                  required
                  value={title}
                  onValue={setTitle}
                />
                <GrowingField
                  label={kind === 'guide' ? 'What you can do after reading' : 'What it is about'}
                  name="summary"
                  look="summary"
                  hint="One or two sentences. They stand on the card and in the search."
                  maxLength={300}
                  value={summary}
                  onValue={setSummary}
                />
              </div>
            }
            {...beside.slots}
          />
        </div>
      </div>

      <AboutSheet
        id={sheet}
        title={`About this ${one}`}
        hidden={preview}
        fields={['slug', 'theme', 'level', 'coverKey', 'coverId']}
      >
        <Box title={`About this ${one}`} data-tour="post-about">
          <Field
            label="Link"
            name="slug"
            hint={
              isLive
                ? `${path}/${address}. When you change it, the old link goes on working.`
                : `${path}/${address || '…'}`
            }
            maxLength={80}
            autoCapitalize="off"
            spellCheck={false}
            required
            value={address}
            onChange={(event) => setSlug(event.target.value)}
          />
          <Select
            label="Theme"
            name="theme"
            required
            value={theme}
            onChange={(event) => setTheme(event.target.value)}
            options={themes[kind].map((one) => ({ value: one, label: themeName(one) }))}
          />
          {kind === 'guide' && (
            <Select
              label="Level"
              name="level"
              required
              value={level}
              onChange={(event) => setLevel(event.target.value as Level)}
              options={levels.map((one) => ({ value: one, label: levelName(one) }))}
            />
          )}
          <CoverField
            coverKey={words.coverKey}
            picture={pictures.find(({ id }) => String(id) === words.coverId)}
            suggest={suggested[kind]}
          />
        </Box>
        {!isLive && (
          <Box title={mayPublish ? 'Before you publish' : 'Before you send'}>
            <ul className="grid gap-3">
              <Check done={Boolean(title.trim() && summary.trim())}>Title and summary</Check>
              <Check done={hasBlocks}>
                {kind === 'guide' ? 'A step or some text' : 'Some text'}
              </Check>
              <Check>Someone else read it</Check>
            </ul>
          </Box>
        )}
      </AboutSheet>
      {beside.dialog}
    </div>
  )
}
