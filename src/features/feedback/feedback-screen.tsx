'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { TextArea } from '@/components/field'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { pages } from '@/components/layout/nav'
import { DiscordButton } from '@/features/site/discord-button'
import { takeFocus } from '@/features/site/sent'
import { SwitchedOff } from '@/features/site/switched-off'
import type { ActionResult } from '@/lib/action-result'
import { linkValues } from '@/lib/link-values'
import { useLinkKey, withLink } from '@/lib/private-link'
import { feedbackOfLink, sendFeedback } from './actions'
import { groupSize, type Questions } from './feedback'
import { MoodField } from './mood-field'

type About = { title: string; day: string; questions: Questions }
type Props = {
  formsOn: boolean
  discordUrl: string | null
  /** The large sign of the club. It stands under the words, however long they are. */
  mark?: ReactNode
}

export function FeedbackScreen(props: Props) {
  return <Screen key={useLinkKey()} {...props} />
}

const look = withLink(feedbackOfLink)

function Screen({ formsOn, discordUrl, mark }: Props) {
  const [about, setAbout] = useState<ActionResult<About> | null>(null)
  const [sent, setSent] = useState<{ isNew: boolean } | null>(null)
  useEffect(() => {
    if (!formsOn) return
    look({}).then(setAbout, () =>
      setAbout({
        ok: false,
        problem: 'failed',
        message: 'We could not reach the site. Check your internet and try again.',
      }),
    )
  }, [formsOn])

  if (sent) {
    return (
      <Halves
        mark={mark}
        title={sent.isNew ? 'Thank you' : 'You answered before'}
        text={
          sent.isNew
            ? 'Your answer helps us with the next event.'
            : 'One answer from each person counts, and we have yours.'
        }
        isNews
      >
        <Yak pose="balloon" className="mx-auto w-80 max-w-full" />
        <ButtonLink href={pages.events.href} prefetch={false}>
          See events
        </ButtonLink>
        {discordUrl && <DiscordButton href={discordUrl} />}
      </Halves>
    )
  }
  if (!formsOn) {
    return (
      <Halves mark={mark} title="How was it?" text="Tell us about the event you came to.">
        <SwitchedOff what="This form" />
      </Halves>
    )
  }
  if (!about) return <Halves mark={mark} title="How was it?" text="One moment." />
  if (!about.ok) {
    return (
      <Halves mark={mark} title="We cannot open this form" text={about.message} isNews>
        <Yak pose="expired" className="mx-auto w-80 max-w-full" />
        <ButtonLink href={pages.events.href} prefetch={false}>
          See events
        </ButtonLink>
      </Halves>
    )
  }
  const { title, day, questions } = about.data
  return (
    <Halves
      mark={mark}
      title="How was it?"
      text={`${title}, ${day}. Two minutes, and nobody sees your name.`}
    >
      <Form
        action={({ mood, liked, better }: Answer, humanToken) =>
          sendFeedback({ mood, liked, better, link: linkValues(location.hash) }, humanToken)
        }
        onDone={setSent}
        submit="Send"
      >
        <MoodField />
        <TextArea
          label={questions.liked}
          name="liked"
          placeholder="One sentence is enough"
          maxLength={1000}
        />
        <TextArea label={questions.better} name="better" placeholder="Be honest" maxLength={1000} />
        <p className="type-body-sm text-muted">
          We keep your answer without your name and without the time. The team sees answers only in
          full groups of {groupSize}. Leave names out of your words too.
        </p>
        <HumanCheck />
      </Form>
    </Halves>
  )
}

type Answer = { mood: '1' | '2' | '3' | '4'; liked: string; better: string }

function Halves({
  title,
  text,
  isNews = false,
  mark,
  children,
}: {
  title: string
  text: string
  /** It took the place of something else, so a screen reader starts here. */
  isNews?: boolean
  mark: ReactNode
  children?: ReactNode
}) {
  return (
    <div className="grid grid-cols-1 gap-10 desktop:grid-cols-[minmax(0,1fr)_minmax(0,37.5rem)] desktop:gap-20">
      <div className="grid grid-cols-1 content-start gap-6 desktop:grid-rows-[auto_auto_1fr]">
        <h1
          key={title}
          ref={isNews ? takeFocus : undefined}
          tabIndex={-1}
          className="type-display-xl wrap-anywhere outline-none"
        >
          {title}
        </h1>
        <p className="max-w-120 type-body-lg wrap-anywhere text-muted">{text}</p>
        <div className="relative max-desktop:hidden">{mark}</div>
      </div>
      <div className="grid min-h-120 grid-cols-1 content-start gap-6 self-start border border-default bg-surface p-[min(2.5rem,6vw)]">
        {children}
      </div>
    </div>
  )
}
