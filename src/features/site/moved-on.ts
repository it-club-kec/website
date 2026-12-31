import 'server-only'
import { refresh } from 'next/cache'
import { ActionProblem } from '@/lib/action-result'

/** Somebody published it, or took it off, while this form was open. The page behind the form learns it too. */
export function movedOn(state: string) {
  refresh()
  return new ActionProblem(
    'refused',
    state === 'published'
      ? 'Somebody else put this on the site in the meantime. Your words are not saved yet. Save again to put them on the site too.'
      : 'Somebody else took this off the site in the meantime. Your words are not saved yet. Save again to keep them as a draft.',
  )
}

export const notInTrash = () =>
  new ActionProblem('refused', 'It is not in the trash any more. Load the page again.')
