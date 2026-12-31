import 'server-only'
import type { PostgrestSingleResponse } from '@supabase/supabase-js'
import { ActionProblem } from '@/lib/action-result'
import { DatabaseError, mustOnceMore } from '@/lib/db/must'
import { mostNames } from './names'

const words: Record<string, string> = {
  batch_is_closed: 'These certificates are made already. Start a new group for a change.',
  too_many: `One group holds at most ${mostNames} people.`,
  admin_only: 'The PDF holds signatures, so only an admin can send it to another address.',
  not_ready: 'Not every certificate is made yet.',
  sending_now: 'This email is going out right now. Look again in a minute.',
  already_approved: 'Somebody approved this group a moment ago. It is being made.',
  not_tested: 'Send a test of this version first.',
  content_changed:
    'Something changed since you opened this page. Load it again and look once more.',
  bad_signatures: 'Choose 1 to 3 signatures that are still there.',
  nothing_to_sign: 'There is nobody in this group yet.',
}

/** Runs one question to the database and turns its refusals into sentences. */
export async function inWords<Data>(
  ask: () => PromiseLike<PostgrestSingleResponse<Data>>,
  onDouble?: Record<string, string>,
) {
  try {
    return await mustOnceMore(ask)
  } catch (error) {
    if (!(error instanceof DatabaseError)) throw error
    if (error.message === 'stale_version') throw new ActionProblem('changed')
    if (error.code === '23505' && onDouble) throw new ActionProblem('invalid', undefined, onDouble)
    const message = words[error.message]
    throw message ? new ActionProblem('refused', message) : error
  }
}
