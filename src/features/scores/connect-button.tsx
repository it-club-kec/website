'use client'

import { useState } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Field } from '@/components/field'
import { Form, SubmitButton } from '@/components/form'
import { useToast } from '@/components/toast'
import { connectRepository } from './points-actions'

export function ConnectButton({
  team,
  repository,
  isByCommits,
}: {
  team: { id: number; name: string }
  /** The one the team has now, like owner/name. */
  repository: string | null
  isByCommits: boolean
}) {
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const close = () => setIsOpen(false)
  return (
    <>
      <Button
        size="md"
        variant={repository ? 'secondary' : 'primary'}
        aria-label={`${repository ? 'Change' : 'Connect'} the repository of ${team.name}`}
        onClick={() => setIsOpen(true)}
      >
        {repository ? 'Change' : 'Connect'}
      </Button>
      <Dialog open={isOpen} onClose={close} title={`Repository of ${team.name}`}>
        <Form
          action={(typed: { repository: string }) => connectRepository({ ...typed, team: team.id })}
          onDone={() => {
            close()
            say({
              message: isByCommits
                ? 'Saved. Its commits show in a minute or two.'
                : 'Saved. Now wait for the first push of the team.',
            })
          }}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                Cancel
              </Button>
              <SubmitButton>Save</SubmitButton>
            </>
          }
        >
          <Field
            label="Link of the repository"
            name="repository"
            placeholder="https://github.com/team/project"
            defaultValue={repository ? `https://github.com/${repository}` : undefined}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={300}
            required
          />
          {repository && (
            <Alert
              title={isByCommits ? 'The count starts again' : 'Commits that arrived already stay'}
            >
              {isByCommits
                ? 'The commits of the old repository go. Those of the new one count from the start of the event.'
                : 'From now on only pushes to the new repository count for this team.'}
            </Alert>
          )}
        </Form>
      </Dialog>
    </>
  )
}
