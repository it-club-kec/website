'use client'

import { Button } from '@/components/button'
import { useAction } from '@/lib/use-action'
import { forgetTeam } from './actions'
import type { Arena } from './arena'
import { forgetTeamHere } from './use-team'

/** On a shared computer in a lab the next team has to get rid of the last one. */
export function ForgetTeam({ arena }: { arena: Arena }) {
  const { run, pending, message } = useAction(forgetTeam, () => forgetTeamHere(arena))
  return (
    <span className="flex flex-wrap items-center gap-x-3">
      {message && (
        <span role="alert" className="type-body-sm text-danger">
          {message}
        </span>
      )}
      <Button variant="ghost" size="sm" loading={pending} onClick={() => run({ arena })}>
        Not your team?
      </Button>
    </span>
  )
}
