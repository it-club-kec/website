'use client'

import { useRef, useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { Badge } from '@/components/badge'
import { Button } from '@/components/button'
import { PageHead } from '@/components/dashboard/page-head'
import { Dialog } from '@/components/dialog'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import type { Arena } from '@/features/dristi/arena'
import { useAction } from '@/lib/use-action'
import { CodePanel, type NewCode } from './code-panel'
import { blockTeam, giveNewCode } from './team-actions'

/** What Block takes off the website, for each part of the festival. */
const hidden: Record<Arena, string> = {
  ctf: 'its name, its points and its solved challenges',
  hackathon: 'its name, its points and its commits',
  games: 'its name and its points, also in the matches',
}

export function TeamHead({
  team: { id, name, blocked },
  arena,
  text,
  children,
}: {
  team: { id: number; name: string; blocked: boolean }
  arena: Arena
  text: string
  /** More buttons, the main one last. */
  children?: ReactNode
}) {
  const [question, setQuestion] = useState<'code' | 'block' | null>(null)
  const [made, setMade] = useState<NewCode | null>(null)
  const codeButton = useRef<HTMLButtonElement>(null)
  const say = useToast()
  const close = () => setQuestion(null)
  const block = useAction(
    blockTeam,
    () => {
      close()
      say({ message: blocked ? 'The team is back' : 'The team is blocked' })
    },
    ({ message }) => blocked && say({ message }),
  )
  const cancel = (
    <Button variant="secondary" onClick={close}>
      Cancel
    </Button>
  )
  return (
    <>
      <PageHead title={name} text={text}>
        {blocked && (
          <Badge tone="danger" className="self-center">
            Blocked
          </Badge>
        )}
        <Button
          variant="secondary"
          size="md"
          loading={blocked && block.pending}
          onClick={() => (blocked ? block.run({ team: id, blocked: false }) : setQuestion('block'))}
        >
          {blocked ? 'Unblock' : 'Block'}
        </Button>
        <Button ref={codeButton} variant="secondary" size="md" onClick={() => setQuestion('code')}>
          New code
        </Button>
        {children}
      </PageHead>
      {made && (
        <CodePanel key={made.code} made={made} opener={codeButton} onDone={() => setMade(null)} />
      )}
      {blocked && (
        <Alert tone="warning" title="This team is blocked">
          The website hides {hidden[arena]}. Its code does not work. Nothing is deleted, and Unblock
          brings everything back.
        </Alert>
      )}
      <Dialog open={question === 'code'} onClose={close} title={`New code for ${name}?`}>
        <Form
          action={giveNewCode}
          extra={{ team: id }}
          requestId
          onDone={(code) => {
            close()
            setMade(code)
          }}
          actions={
            <>
              {cancel}
              <SubmitButton>Make a new code</SubmitButton>
            </>
          }
        >
          <p className="text-muted">
            For a team that lost its code. The old code stops at once on every phone and computer of
            the team. They keep their points.
          </p>
        </Form>
      </Dialog>
      <Dialog
        open={question === 'block'}
        onClose={close}
        title={`Block ${name}?`}
        actions={
          <>
            {cancel}
            <Button
              variant="danger"
              loading={block.pending}
              onClick={() => block.run({ team: id, blocked: true })}
            >
              Block the team
            </Button>
          </>
        }
      >
        <p className="text-muted">
          The website hides {hidden[arena]}. The code of the team stops working. Nothing is deleted,
          and you can bring everything back with Unblock.
        </p>
        {!blocked && block.message && <Alert tone="danger" title={block.message} live />}
      </Dialog>
    </>
  )
}
