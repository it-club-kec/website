'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Writer } from '@/components/writer/writer'
import { Button } from '@/components/button'
import { Checkbox } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { PageHead } from '@/components/dashboard/page-head'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import type { SitePicture } from '@/features/media/picture'
import { StateBadge } from '@/features/posts/state-badge'
import type { Block } from '@/lib/blocks'
import type { FormValues } from '@/lib/form-values'
import { makeSlug } from '@/lib/slug'
import { useEditing } from '@/lib/use-editing'
import { savePage } from './page-actions'
import { PageMenu } from './page-menu'
import type { EditedPage } from './page-staff'
import type { PageWords } from './page-words'

/** For the sentence "You both changed: ...". */
const names: Record<keyof PageWords, string> = {
  title: 'title',
  slug: 'address',
  inMenu: 'link in the footer',
  blocks: 'text',
}

const read = (typed: FormValues): PageWords => ({
  title: String(typed.title ?? ''),
  slug: String(typed.slug ?? ''),
  inMenu: typed.inMenu ? 'on' : '',
  blocks: String(typed.blocks ?? '[]'),
})

type EditorProps = {
  page: EditedPage | null
  /** For a new one that the site waits for, like /privacy. */
  start?: Pick<PageWords, 'title' | 'slug' | 'blocks'>
  pictures?: SitePicture[]
  savedAgo: string
}

/** Next keeps a page that somebody left, so a link to a new page starts an empty form. */
export function PageEditor(props: EditorProps) {
  return <Editor key={useRouter().bfcacheId} {...props} />
}

function Editor({ page, start, pictures = [], savedAgo }: EditorProps) {
  const say = useToast()
  const { replace } = useRouter()
  const then = useRef<'save' | 'publish'>('save')
  const [preview, setPreview] = useState(false)
  const [known, setKnown] = useState(pictures)
  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  const [isMoving, setIsMoving] = useState(false)
  const { round, values, both, form, save } = useEditing<PageWords>({
    loaded: page?.words ?? { title: '', slug: '', blocks: '[]', ...start, inMenu: '' },
    version: page?.version ?? 0,
    read,
  })
  const isLive = page?.state === 'published'

  async function send(typed: FormValues) {
    const asked = then.current
    let leaves = false
    setIsMoving(!page)
    try {
      const answer = await save(typed, async (mine, version) => {
        const sent = await savePage({
          ...mine,
          id: page?.id ?? null,
          version,
          was: page?.state ?? 'draft',
          then: asked,
        })
        if (sent.ok) setKnown(sent.data.pictures)
        return sent
      })
      if (!answer.ok || !answer.data.saved) return answer
      setLastSaved(typed)
      say({
        message:
          asked === 'publish'
            ? 'Published. It is on the site now.'
            : isLive
              ? 'Saved. It is on the site now.'
              : 'Saved',
      })
      if (!page) {
        leaves = true
        replace(`/dashboard/pages/${answer.data.id}` as Route)
      }
      return answer
    } finally {
      // Also when nothing came back, or the form stays locked with everything in it.
      if (!leaves) setIsMoving(false)
    }
  }

  /** Errors stand on fields, so the preview closes. */
  function press(next: 'save' | 'publish') {
    then.current = next
    setPreview(false)
  }

  return (
    <Form key={round} action={send}>
      <div
        ref={form}
        inert={isMoving}
        className="grid grid-cols-1 gap-5 tablet:gap-6 desktop:gap-8"
      >
        <PageHead
          title={page ? 'Edit page' : 'New page'}
          text={page ? `Saved ${savedAgo}` : 'Nobody sees it until it is published.'}
        >
          <StateBadge state={page?.state ?? 'draft'} />
          <Button variant="secondary" size="md" onClick={() => setPreview(!preview)}>
            {preview ? 'Write' : 'Preview'}
          </Button>
          <SubmitButton
            size="md"
            variant={isLive ? 'primary' : 'secondary'}
            onClick={() => press('save')}
          >
            Save
          </SubmitButton>
          {!isLive && (
            <SubmitButton size="md" onClick={() => press('publish')}>
              Publish
            </SubmitButton>
          )}
          {page && (
            <PageMenu
              inEditor
              page={{
                id: page.id,
                slug: page.words.slug,
                title: 'this page',
                state: page.state,
              }}
            />
          )}
        </PageHead>
        {both && page && (
          <EditedTogether
            parts={both.map((part) => names[part])}
            theirs={`/dashboard/pages/${page.id}` as Route}
          />
        )}
        <Fields
          words={values}
          pictures={known}
          followsTitle={!page && !start}
          isFixed={(page?.words ?? start)?.slug === 'privacy'}
          isLive={isLive}
          preview={preview}
        />
      </div>
      <LeaveGuard saved={lastSaved} hasMore={both !== null} />
    </Form>
  )
}

function Fields({
  words,
  pictures,
  followsTitle,
  isFixed,
  isLive,
  preview,
}: {
  words: PageWords
  pictures: SitePicture[]
  followsTitle: boolean
  isFixed: boolean
  isLive: boolean
  preview: boolean
}) {
  const [title, setTitle] = useState(words.title)
  /** Null while it follows the title. */
  const [slug, setSlug] = useState(followsTitle ? null : words.slug)
  const address = slug ?? makeSlug(title)
  return (
    <div className="flex flex-col gap-6 desktop:flex-row desktop:items-start">
      <div className="flex min-w-0 flex-col gap-6 desktop:grow desktop:basis-0">
        <div hidden={preview}>
          <Box title="Start">
            <Field
              label="Title"
              name="title"
              maxLength={120}
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Box>
        </div>
        <Box title={preview ? 'Preview' : 'Text'}>
          {preview && <p className="max-w-190 type-display-lg wrap-anywhere">{title}</p>}
          <div className={preview ? 'w-full max-w-190' : undefined}>
            <Writer
              label="Text"
              name="blocks"
              blocks={JSON.parse(words.blocks) as Block[]}
              pictures={pictures}
              preview={preview}
            />
          </div>
        </Box>
      </div>
      <div hidden={preview} className="desktop:w-80 desktop:shrink-0">
        <Box title="Link">
          <Field
            label="Address"
            name="slug"
            hint={
              isFixed
                ? '/privacy. The whole site links to it, so it stays.'
                : isLive
                  ? `/${address}. When you change it, the old link goes on working.`
                  : `/${address || '…'}`
            }
            maxLength={80}
            autoCapitalize="off"
            spellCheck={false}
            required
            readOnly={isFixed}
            value={address}
            onChange={(event) => setSlug(event.target.value)}
          />
          {isFixed ? (
            <p className="type-body-sm text-muted">The footer links to it already.</p>
          ) : (
            <Checkbox
              label="Show a link in the footer"
              name="inMenu"
              defaultChecked={words.inMenu === 'on'}
            />
          )}
        </Box>
      </div>
    </div>
  )
}
