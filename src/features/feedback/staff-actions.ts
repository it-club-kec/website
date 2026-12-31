'use server'

import { refresh } from 'next/cache'
import { eventForStaff } from '@/features/events/staff'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { DatabaseError, must } from '@/lib/db/must'
import { spreadsheet } from '@/lib/spreadsheet'
import { nepalDay } from '@/lib/time'
import { groupSize, moods, usualQuestions } from './feedback'
import { eventSchema, questionsSchema } from './schema'
import { resultsOf } from './staff'

const reasons: Record<string, string> = {
  has_answers: 'Somebody has answered already, so the questions stay as they are.',
  too_few: `Fewer than ${groupSize} people were checked in, so their answers would never show.`,
  not_open: 'You can ask from the end of a published event until 30 days after it.',
}

function read<T>(answer: Parameters<typeof must<T>>[0]) {
  try {
    return must<T>(answer)
  } catch (error) {
    const reason = error instanceof DatabaseError && reasons[error.message]
    throw reason ? new ActionProblem('refused', reason) : error
  }
}

export const saveQuestions = staffAction({
  name: 'feedback.questions',
  right: 'events',
  input: questionsSchema,
  run: async ({ values: { event, liked, better }, db }) => {
    read(await db.rpc('feedback_questions', { p_event: event, p_liked: liked, p_better: better }))
    refresh()
  },
})

export const askPeople = staffAction({
  name: 'feedback.ask',
  right: 'events',
  input: eventSchema,
  run: async ({ values: { event }, db }) => {
    const people = read<number>(await db.rpc('feedback_ask', { p_event: event }))
    refresh()
    return { people }
  },
})

/** Three lists under each other. A row with a mood and its words would show what belongs together. */
export const downloadFeedback = staffAction({
  name: 'feedback.download',
  right: 'events',
  input: eventSchema,
  run: async ({ values: { event: id } }) => {
    const [event, results] = await Promise.all([eventForStaff(id), resultsOf(id)])
    if (!event) throw new ActionProblem('refused', 'This event is in the trash.')
    const questions = results.questions ?? usualQuestions
    return {
      name: `${event.slug}-feedback-${nepalDay(Date.now())}.csv`,
      text: spreadsheet([
        ['Question', 'Answer', 'People'],
        ...moods.map(({ value, label }) => ['How was it?', label, results.moods[value] ?? 0]),
        ...results.liked.map((words) => [questions.liked, words, 1]),
        ...results.better.map((words) => [questions.better, words, 1]),
      ]),
    }
  },
})
