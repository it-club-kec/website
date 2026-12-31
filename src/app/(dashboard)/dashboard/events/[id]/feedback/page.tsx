import type { Metadata } from 'next'
import { Yak } from '@/components/art/yak'
import { Box } from '@/components/dashboard/box'
import { staffPage } from '@/components/dashboard/staff-page'
import { EventHead, eventLine } from '@/features/events/event-head'
import { eventOr404 } from '@/features/events/staff'
import {
  daysToAnswer,
  groupSize,
  moods,
  usualQuestions,
  type Results,
} from '@/features/feedback/feedback'
import { AskPeople, DownloadAnswers } from '@/features/feedback/feedback-buttons'
import { QuestionsForm } from '@/features/feedback/questions-form'
import { resultsOf } from '@/features/feedback/staff'
import { amount } from '@/lib/time'

export const metadata: Metadata = { title: 'Feedback of an event' }
export const instant = false

const waits = ({ answered, shown, state }: Results) => {
  const waiting = answered - shown
  if (waiting === 0) return null
  const rule = `Answers show in full groups of ${groupSize}, so nobody can guess whose they are.`
  const more = amount(waiting, 'more answer', 'more answers')
  if (state === 'over') return `${rule} ${more} will stay hidden.`
  return shown > 0 ? `${rule} ${more} ${waiting === 1 ? 'waits' : 'wait'}.` : rule
}

function whyNot({ state, came }: Results, isCancelled: boolean) {
  if (state === null) {
    return isCancelled
      ? 'This event was cancelled, so there is nothing to ask.'
      : 'Publish the event first. After it you can ask people here.'
  }
  if (state === 'early') return 'You can ask people here when the event is over.'
  if (state === 'over') return `Answers were open for ${daysToAnswer} days after the event.`
  if (came < groupSize) {
    return `You can ask when at least ${groupSize} people were checked in. With fewer, their answers would never show.`
  }
  return null
}

export default staffPage<PageProps<'/dashboard/events/[id]/feedback'>>(
  { right: 'events' },
  async ({ params }) => {
    const event = await eventOr404(params)
    const { id, title } = event
    const results = await resultsOf(id)
    const { came, answered, shown, liked, better, asked } = results
    const questions = results.questions ?? usualQuestions
    const note = waits(results)
    const closed = whyNot(results, event.isCancelled)
    return (
      <>
        <EventHead id={id} title={title} text={eventLine(event)} current="feedback">
          {shown > 0 && <DownloadAnswers event={id} />}
        </EventHead>
        <Box title={`${answered} of ${amount(came, 'person', 'people')} answered`}>
          {shown > 0 && (
            <ul className="grid grid-cols-2 gap-6 tablet:grid-cols-4">
              {moods.map(({ value, label, pose }) => (
                <li key={value} className="grid justify-items-center gap-1 text-center">
                  <Yak pose={pose} className="w-30 max-w-full" />
                  <span className="type-heading-lg">{results.moods[value] ?? 0}</span>
                  <span className="type-body-sm text-muted">{label}</span>
                </li>
              ))}
            </ul>
          )}
          {note && <p className="type-body-sm text-muted">{note}</p>}
          {closed ? (
            <p className="type-body-sm text-muted">{closed}</p>
          ) : (
            <AskPeople event={id} came={came} asked={asked} />
          )}
        </Box>
        <div className="grid grid-cols-1 items-start gap-6 desktop:grid-cols-[42fr_25fr]">
          <Box title="What people said">
            <Said question={questions.liked} answers={liked} />
            <Said question={questions.better} answers={better} />
            {liked.length + better.length === 0 && <p>Nothing to read yet.</p>}
            <p className="type-body-sm text-muted">
              Answers have no names, so people can be honest.
            </p>
          </Box>
          <Box title="Questions">
            {answered > 0 ? (
              <>
                <ol className="grid list-decimal gap-2 pl-5 wrap-anywhere">
                  <li>{questions.liked}</li>
                  <li>{questions.better}</li>
                </ol>
                <p className="type-body-sm text-muted">
                  Somebody has answered, so the questions stay as they are.
                </p>
              </>
            ) : (
              <QuestionsForm key={id} event={id} questions={questions} />
            )}
          </Box>
        </div>
      </>
    )
  },
)

function Said({ question, answers }: { question: string; answers: string[] }) {
  if (answers.length === 0) return null
  return (
    <section className="grid grid-cols-1 gap-4">
      <h3 className="type-label-md wrap-anywhere">{question}</h3>
      <ul className="grid grid-cols-1 gap-4">
        {answers.map((words, place) => (
          <li
            key={place}
            className="border-l-4 border-(--kec-bg-brand) py-1 pl-4 wrap-anywhere whitespace-pre-line"
          >
            {words}
          </li>
        ))}
      </ul>
    </section>
  )
}
