'use server'

import { publicAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { must } from '@/lib/db/must'
import { feedbackTicket, isLinkCode } from '@/lib/links'
import { formatDay } from '@/lib/time'
import { usualQuestions } from './feedback'
import { answerSchema, linkSchema } from './schema'

const badLink = 'This link does not work. Open it again from our newest email to you.'
const oldLink = 'This link is too old. We asked for answers for 30 days after the event.'

/** Which event the link is about, and its questions. It changes nothing. */
export const feedbackOfLink = publicAction({
  name: 'feedback.look',
  input: linkSchema,
  askHuman: false,
  limits: () => [],
  run: async ({ values: { code, ...link }, db }) => {
    if (!isLinkCode('feedback', link, code)) throw new ActionProblem('refused', badLink)
    const [about] = must(await db.rpc('feedback_about', { p_public_id: link.id }))
    if (!about || about.state === 'early') throw new ActionProblem('refused', badLink)
    if (about.state === 'over') throw new ActionProblem('refused', oldLink)
    return {
      title: about.title,
      day: formatDay(about.starts_at),
      questions: {
        liked: about.liked ?? usualQuestions.liked,
        better: about.better ?? usualQuestions.better,
      },
    }
  },
})

/**
 * The database gets the answer without the person: first we ask it which event the link is about, and
 * then we send the answer with a ticket that only we can make. Nothing here may write down both.
 */
export const sendFeedback = publicAction({
  name: 'feedback.send',
  input: answerSchema,
  // Nobody can guess the code, so the loose limit of `publicAction` is enough.
  limits: () => [],
  run: async ({ values: { link, mood, liked, better }, db }) => {
    const { code, ...person } = link
    if (!isLinkCode('feedback', person, code)) throw new ActionProblem('refused', badLink)
    const [about] = must(await db.rpc('feedback_about', { p_public_id: person.id }))
    if (!about) throw new ActionProblem('refused', badLink)
    const result = must(
      await db.rpc('feedback_save', {
        p_event: about.event_id,
        p_ticket: feedbackTicket(person.id),
        p_mood: mood,
        p_liked: liked,
        p_better: better,
      }),
    )
    if (result === 'closed') throw new ActionProblem('refused', oldLink)
    return { isNew: result === 'saved' }
  },
})
