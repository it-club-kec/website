'use client'

import { useState } from 'react'
import { HomeStrip, PlainStrip } from '@/components/cards/home-strip'
import { RadioGroup } from '@/components/choice'
import { Box } from '@/components/dashboard/box'
import { EditedTogether } from '@/components/dashboard/edited-together'
import { PageHead } from '@/components/dashboard/page-head'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { LeaveGuard } from '@/components/leave-guard'
import { useToast } from '@/components/toast'
import type { FormValues } from '@/lib/form-values'
import { useEditing } from '@/lib/use-editing'
import { saveStrip } from './notice-actions'
import type { StripShows, StripWords } from './notice-words'

/** For the sentence "You both changed: ...". */
const names: Record<keyof StripWords, string> = {
  shows: 'what it shows',
  label: 'small label',
  message: 'message',
  button: 'button',
  link: 'where the button leads',
  starts: 'start',
  ends: 'end',
  emptyText: 'words for no event',
}

const choices = [
  { value: 'event', label: 'The next event, by itself' },
  { value: 'own', label: 'My own message' },
  { value: 'nothing', label: 'No words, only a plain line' },
]

export function StripEditor({
  words,
  version,
  byItself,
}: {
  words: StripWords
  version: number
  /** What the strip says now when it shows the next event. */
  byItself: Parameters<typeof HomeStrip>[0]
}) {
  const say = useToast()
  const [lastSaved, setLastSaved] = useState<FormValues | null>(null)
  const { round, values, both, form, save } = useEditing<StripWords>({
    loaded: words,
    version,
    // Fields that are not on the page keep what they had.
    read: (typed) =>
      Object.fromEntries(
        Object.entries(words).map(([name, before]) => {
          const isDate = name === 'starts' || name === 'ends'
          const isShown = typed.shows === 'own' || name === 'shows' || name === 'emptyText'
          return [name, String(typed[name] ?? (isDate && isShown ? '' : before))]
        }),
      ) as StripWords,
  })

  async function send(typed: FormValues) {
    const answer = await save(typed, (mine, version) => saveStrip({ ...mine, version }))
    if (!answer.ok || !answer.data.saved) return answer
    setLastSaved(typed)
    const { shows, starts } = answer.data.current
    const isLater = shows === 'own' && Date.parse(`${starts}+05:45`) > Date.now()
    say({
      message:
        shows === 'nothing'
          ? 'Saved. Home shows a plain line now.'
          : isLater
            ? 'Saved. It shows from its start on.'
            : 'Saved. Home shows it now.',
    })
    return answer
  }

  return (
    <Form key={round} action={send}>
      <div ref={form} className="grid grid-cols-1 gap-5 tablet:gap-6 desktop:gap-8">
        <PageHead title="Home strip" text="The strip under the first screen of Home.">
          <SubmitButton size="md">Save</SubmitButton>
        </PageHead>
        {both && (
          <EditedTogether
            parts={both.map((part) => names[part])}
            theirs="/dashboard/notices/strip"
          />
        )}
        <Fields words={values} byItself={byItself} />
      </div>
      <LeaveGuard saved={lastSaved} hasMore={both !== null} />
    </Form>
  )
}

function Fields({
  words,
  byItself,
}: {
  words: StripWords
  byItself: Parameters<typeof HomeStrip>[0]
}) {
  const [shown, setShown] = useState(words)
  const field = (name: 'label' | 'message' | 'button' | 'link' | 'starts' | 'ends') => ({
    name,
    value: shown[name],
    onChange: (event: { target: { value: string } }) =>
      setShown((now) => ({ ...now, [name]: event.target.value })),
  })
  const { shows } = shown
  return (
    <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[minmax(0,1fr)_25rem]">
      <div className="grid grid-cols-1 gap-6">
        <Box title="What it shows">
          <RadioGroup
            label="Choose one"
            name="shows"
            required
            options={choices}
            value={shows}
            onChange={(next) => setShown((now) => ({ ...now, shows: next as StripShows }))}
          />
          {shows === 'own' && (
            <>
              <Field
                label="Small label"
                maxLength={40}
                hint="One word, like News. It can stay empty."
                {...field('label')}
              />
              <Field
                label="Message"
                maxLength={160}
                hint="One short sentence."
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
                  placeholder="/gallery"
                  autoCapitalize="off"
                  spellCheck={false}
                  {...field('link')}
                />
              </div>
            </>
          )}
        </Box>
        {shows === 'own' && (
          <Box title="When it shows">
            <div className="grid grid-cols-1 gap-4 tablet:grid-cols-2">
              <Field
                label="From"
                type="datetime-local"
                hint="Nepal time. Empty means now."
                {...field('starts')}
              />
              <Field
                label="Until"
                type="datetime-local"
                hint="Nepal time. Empty means until you change it."
                {...field('ends')}
              />
            </div>
            <p className="type-body-sm text-muted">
              Before and after that, the strip shows the next event.
            </p>
          </Box>
        )}
        <div hidden={shows === 'nothing'}>
          <Box title="When no event is planned">
            <Field
              label="It says"
              name="emptyText"
              maxLength={160}
              defaultValue={words.emptyText}
              hint="A link to Discord comes after it."
              required
            />
          </Box>
        </div>
      </div>
      <Box title="Preview">
        {shows === 'nothing' ? (
          <>
            <PlainStrip />
            <p className="text-muted">
              Home shows only this line, so the yak has something to stand on.
            </p>
          </>
        ) : (
          <div inert>
            {shows === 'own' ? (
              <HomeStrip
                narrow
                label={shown.label}
                text={shown.message || 'Message'}
                link={shown.button ? { label: shown.button, href: '/' } : null}
              />
            ) : (
              <HomeStrip narrow {...byItself} />
            )}
          </div>
        )}
      </Box>
    </div>
  )
}
