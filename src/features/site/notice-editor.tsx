'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'
import { Yak } from '@/components/art/yak'
import { Badge } from '@/components/badge'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { PageHead } from '@/components/dashboard/page-head'
import { Field, TextArea } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { NoticeCard } from '@/components/layout/notice-dialog'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import type { FormValues } from '@/lib/form-values'
import { useEditing } from '@/lib/use-editing'
import { saveNotice } from './notice-actions'
import { NoticeMenu } from './notice-menu'
import type { EditedNotice } from './notice-staff'
import { statusLooks, type NoticeStatus, type NoticeWords } from './notice-words'

/** For the sentence "You both changed: ...". */
const names: Record<keyof NoticeWords, string> = {
  title: 'title',
  message: 'message',
  button: 'button',
  link: 'where the button leads',
  starts: 'start',
  ends: 'end',
}

const read = (typed: FormValues): NoticeWords => {
  const text = (name: keyof NoticeWords) => String(typed[name] ?? '')
  return {
    title: text('title'),
    message: text('message'),
    button: text('button'),
    link: text('link'),
    starts: text('starts'),
    ends: text('ends'),
  }
}

type EditorProps = {
  notice: EditedNotice | null
  status: NoticeStatus
  /** The start of a new one. */
  now: string
}

/** Next keeps a page that somebody left, so a link to a new notice starts an empty form. */
export function NoticeEditor(props: EditorProps) {
  return <Editor key={useRouter().bfcacheId} {...props} />
}

function Editor({ notice, status, now }: EditorProps) {
  const say = useToast()
  const { replace } = useRouter()
  const then = useRef<'save' | 'publish'>('save')
  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  const [isMoving, setIsMoving] = useState(false)
  const [requestId] = useState(() => crypto.randomUUID())
  const isDraft = status === 'draft'
  const { round, values, both, form, save } = useEditing<NoticeWords>({
    loaded: notice?.words ?? {
      title: '',
      message: '',
      button: '',
      link: '',
      starts: now,
      ends: '',
    },
    version: notice?.version ?? 0,
    read,
  })

  async function send(typed: FormValues) {
    const asked = then.current
    let leaves = false
    setIsMoving(!notice)
    try {
      const answer = await save(typed, (mine, version) =>
        saveNotice({
          ...mine,
          ...{ id: notice?.id ?? null, version, requestId },
          ...{ was: notice?.state ?? 'draft', then: asked },
        }),
      )
      if (!answer.ok || !answer.data.saved) return answer
      setLastSaved(typed)
      const isLater = Date.parse(answer.data.startsAt) > Date.now()
      say({
        message:
          asked === 'save' ? 'Saved' : isLater ? 'It shows from its start on' : 'It is on Home now',
      })
      if (!notice) {
        leaves = true
        replace(`/dashboard/notices/${answer.data.id}` as Route)
      }
      return answer
    } finally {
      // Also when nothing came back, or the form stays locked with everything in it.
      if (!leaves) setIsMoving(false)
    }
  }

  return (
    <Form key={round} action={send}>
      <div
        ref={form}
        inert={isMoving}
        className="grid grid-cols-1 gap-5 tablet:gap-6 desktop:gap-8"
      >
        <PageHead
          title={notice ? 'Edit notice' : 'New notice'}
          text="Write it, choose when it shows, then turn it on."
        >
          {notice && (
            <Badge tone={statusLooks[status].tone} className="self-center">
              {statusLooks[status].label}
            </Badge>
          )}
          <SubmitButton
            size="md"
            variant={isDraft ? 'secondary' : 'primary'}
            onClick={() => (then.current = 'save')}
          >
            {isDraft ? 'Save draft' : 'Save'}
          </SubmitButton>
          {isDraft && (
            <SubmitButton size="md" onClick={() => (then.current = 'publish')}>
              Turn on
            </SubmitButton>
          )}
          {notice && (
            <NoticeMenu inEditor notice={{ id: notice.id, title: 'this notice', status }} />
          )}
        </PageHead>
        {both && notice && (
          <EditedTogether
            parts={both.map((part) => names[part])}
            theirs={`/dashboard/notices/${notice.id}` as Route}
          />
        )}
        <Fields words={values} />
      </div>
      <LeaveGuard saved={lastSaved} hasMore={both !== null} />
    </Form>
  )
}

function Fields({ words }: { words: NoticeWords }) {
  const [shown, setShown] = useState(words)
  const field = (name: 'title' | 'message' | 'button' | 'link') => ({
    name,
    value: shown[name],
    onChange: (event: { target: { value: string } }) =>
      setShown((now) => ({ ...now, [name]: event.target.value })),
  })
  return (
    <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[minmax(0,1fr)_25rem]">
      <div className="grid grid-cols-1 gap-6">
        <Box title="What it says">
          <Field label="Title" maxLength={80} required {...field('title')} />
          <TextArea
            label="Message"
            rows={4}
            maxLength={400}
            hint="Two short sentences at most."
            required
            {...field('message')}
          />
          <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
            <Field
              label="Button"
              maxLength={40}
              hint="Leave both empty for no button."
              {...field('button')}
            />
            <Field
              label="Opens"
              maxLength={500}
              placeholder="/events"
              autoCapitalize="off"
              spellCheck={false}
              {...field('link')}
            />
          </div>
        </Box>
        <Box title="When it shows">
          <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
            <Field
              label="From"
              name="starts"
              type="datetime-local"
              defaultValue={words.starts}
              hint="Nepal time."
              required
            />
            <Field
              label="Until"
              name="ends"
              type="datetime-local"
              defaultValue={words.ends}
              hint="Nepal time."
              required
            />
          </div>
          <p className="type-body-sm text-muted">
            It opens on Home. A person who closed it does not see it again.
          </p>
        </Box>
      </div>
      <Box title="Preview">
        <div inert className="border border-strong wrap-anywhere">
          <NoticeCard
            stacked
            words="preview"
            art={<Yak pose="send" />}
            notice={{
              title: shown.title || 'Title',
              message: shown.message || 'Message',
              buttonLabel: shown.button || null,
              link: shown.button ? '/' : null,
            }}
          />
        </div>
      </Box>
    </div>
  )
}
