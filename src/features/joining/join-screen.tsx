'use client'

import { useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { Yak } from '@/components/art/yak'
import { Button, ButtonLink } from '@/components/button'
import { ChipGroup } from '@/components/choice'
import { Field, Select, TextArea, type Option } from '@/components/field'
import { FileUpload } from '@/components/file-upload'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { pages } from '@/components/layout/nav'
import { NewsTick } from '@/features/contacts/news-tick'
import { DiscordButton } from '@/features/site/discord-button'
import { Sent, takeFocus } from '@/features/site/sent'
import { SwitchedOff } from '@/features/site/switched-off'
import { askToJoin, waitForJoining } from './actions'
import { cvMegabytes } from './limits'

type Step = 'open' | 'sent' | 'closed' | 'waiting'

const join = {
  title: (
    <>
      Join <br className="max-tablet:hidden" />
      the club
    </>
  ),
  text: 'You do not need to know how to code. You need a few free hours a month.',
}
const tops: Record<Step, { title: ReactNode; text?: string }> = {
  open: join,
  sent: join,
  closed: { title: 'Joining is closed' },
  waiting: {
    title: 'You are on the list',
    text: 'We will email you when joining opens. Until then, our events are open to everyone.',
  },
}

export function JoinScreen({
  joiningOpen,
  closedText,
  discordUrl,
  formsOn = true,
  semesters,
  interests,
}: {
  joiningOpen: boolean
  closedText: string
  discordUrl: string
  /** The off switch for every public form. */
  formsOn?: boolean
  semesters: Option[]
  interests: Option[]
}) {
  // What the server said after sending. It knows better than a page that was loaded an hour ago.
  const [answer, setAnswer] = useState<Step>()
  // Joining can close and open again while someone fills this in. Nothing they typed may get lost.
  const [typed, setTyped] = useState<Partial<Parameters<typeof askToJoin>[0]>>({})
  const [cv, setCv] = useState<File>()
  // Choosing nothing in the window of the phone does not take a file away on every phone. The button does.
  const [cvRound, setCvRound] = useState({ id: 0, touched: false })
  const step = answer ?? (joiningOpen ? 'open' : 'closed')
  const { title, text = closedText } = tops[step]

  const keep = (input: typeof typed) => setTyped((before) => ({ ...before, ...input }))

  const emailField = (
    <Field
      label="College or personal email"
      name="email"
      type="email"
      placeholder="you@example.com"
      autoComplete="email"
      defaultValue={typed.email}
      hint={
        step === 'closed'
          ? 'The one you check every day. We send one email when joining opens, nothing else.'
          : 'The one you use most and check every day. Our answer goes there.'
      }
      required
    />
  )

  return (
    <div className="relative grid grid-cols-1 gap-10 desktop:grid-cols-2 desktop:items-start desktop:gap-20">
      <div className="grid grid-cols-1 gap-6">
        <h1
          key={step}
          ref={answer && answer !== 'sent' ? takeFocus : undefined}
          tabIndex={-1}
          className="type-display-xl outline-none"
        >
          {title}
        </h1>
        <p className="max-w-120 type-body-lg text-muted">{text}</p>
      </div>

      <div className="grid grid-cols-1 gap-6 border border-default bg-surface px-[min(1.25rem,5vw)] py-6 tablet:p-10">
        {answer === 'open' && <Alert title="Joining opened a moment ago" live />}
        {answer === 'closed' && <Alert title="Joining closed a moment ago" live />}

        {!formsOn && !answer && <SwitchedOff what="This form" />}
        {(formsOn || answer) && step === 'open' && (
          <Form
            action={(input: Parameters<typeof askToJoin>[0], humanToken?: string) => {
              keep(input)
              return askToJoin({ ...input, ...(cv && { cv }) }, humanToken)
            }}
            onDone={({ result }) => setAnswer(result === 'saved' ? 'sent' : 'closed')}
            submit="Send"
            submitIcon="arrow-forward"
          >
            <Field
              label="Full name"
              name="name"
              placeholder="As on your college ID"
              autoComplete="name"
              defaultValue={typed.name}
              required
            />
            {emailField}
            <Field
              label="Mobile number"
              name="phone"
              type="tel"
              inputMode="tel"
              placeholder="98XXXXXXXX"
              autoComplete="tel"
              defaultValue={typed.phone}
              hint="10 digits, starting with 97 or 98."
              required
            />
            <Select
              label="Semester"
              name="semester"
              options={semesters}
              defaultValue={typed.semester}
              required
            />
            <TextArea
              label="What do you want to work on?"
              name="message"
              placeholder="A sentence is enough"
              defaultValue={typed.message}
            />
            <ChipGroup
              label="I like"
              name="interests"
              options={interests}
              defaultValue={typed.interests}
            />
            <div className="grid grid-cols-1 gap-3">
              <p className="type-label-md">Your CV, if you have one</p>
              <FileUpload
                key={cvRound.id}
                label="Choose or drop your CV"
                name="cv"
                accept="application/pdf,.pdf"
                maxMegabytes={cvMegabytes}
                hint={`A PDF under ${cvMegabytes} MB, 10 pages at most`}
                onFile={(file) => {
                  setCv(file ?? undefined)
                  setCvRound(({ id }) => ({ id, touched: true }))
                }}
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="type-body-sm text-muted">
                  Only the club members who answer requests can open it.
                </p>
                {cvRound.touched && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setCv(undefined)
                      setCvRound(({ id }) => ({ id: id + 1, touched: false }))
                    }}
                  >
                    Remove the CV
                  </Button>
                )}
              </div>
            </div>
            <NewsTick askClass={false} askPhone={false} typed={typed} />
            <HumanCheck />
          </Form>
        )}

        {step === 'sent' && (
          <Sent title="Request sent" text="We will email you our answer.">
            <ButtonLink href={pages.events.href} iconAfter="arrow-forward">
              See events
            </ButtonLink>
            <DiscordButton href={discordUrl} />
          </Sent>
        )}

        {step === 'closed' && (
          <>
            <Yak pose="sleep" className="mx-auto w-60 max-w-full tablet:w-80" />
            {(formsOn || answer) && (
              <Form
                action={(input: Parameters<typeof waitForJoining>[0], humanToken?: string) => {
                  keep(input)
                  return waitForJoining(input, humanToken)
                }}
                onDone={({ result }) => setAnswer(result === 'saved' ? 'waiting' : 'open')}
                submit="Tell me when it opens"
              >
                {emailField}
                <HumanCheck />
              </Form>
            )}
          </>
        )}

        {step === 'waiting' && (
          <>
            <Yak pose="send" className="mx-auto w-60 max-w-full tablet:w-80" />
            <ButtonLink href={pages.events.href}>See events</ButtonLink>
            <DiscordButton href={discordUrl} />
          </>
        )}
      </div>
    </div>
  )
}
