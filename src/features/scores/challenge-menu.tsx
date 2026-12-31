'use client'

import { useRouter } from 'next/navigation'
import { useState, type RefObject } from 'react'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { Dialog } from '@/components/dialog'
import type { LeaveAsker } from '@/components/leave-guard'
import { Menu } from '@/components/menu'
import { useToast } from '@/components/toast'
import { amount } from '@/lib/time'
import { useAction } from '@/lib/use-action'
import { arenaPage, challengeTile } from './addresses'
import { changeChallenge } from './challenge-actions'
import { Question, useFocusWhenGone } from './dialog-parts'

const questions = {
  'take-back': {
    title: 'Take this challenge off the board?',
    text: 'Players do not see it any more and cannot send a flag. It is a draft again.',
    button: 'Take off the board',
    done: 'The challenge is a draft again',
  },
  delete: {
    title: 'Delete this challenge?',
    text: 'It goes to the trash on the page with all challenges. You can bring it back from there.',
    button: 'Delete',
    done: 'The challenge is in the trash',
  },
}

export function useChallengeMenu({
  id,
  event,
  isPublished,
  solved,
  guard,
}: {
  id: number
  event: number
  title: string
  isPublished: boolean
  solved: number
  /** Of the form on the page. It asks before "Delete" takes the form away. */
  guard: RefObject<LeaveAsker | null>
}) {
  const [question, setQuestion] = useState<keyof typeof questions>('delete')
  const [isOpen, setIsOpen] = useState(false)
  const say = useToast()
  const router = useRouter()
  const close = () => setIsOpen(false)
  const ask = (next: typeof question) => () => {
    const go = () => {
      setQuestion(next)
      setIsOpen(true)
    }
    if (next !== 'delete' || !guard.current) return go()
    guard.current.ask({ go, title: 'Go on without saving?', button: 'Go on' })
  }
  const { title, text, button, done } = questions[question]
  return {
    button: (
      <Menu
        label="More"
        size="md"
        variant="secondary"
        items={[
          ...(isPublished
            ? [
                {
                  label: 'Take off the board',
                  icon: 'visibility-off',
                  onSelect: ask('take-back'),
                } as const,
              ]
            : []),
          { label: 'Delete', icon: 'delete', danger: true, onSelect: ask('delete') },
        ]}
      />
    ),
    dialogs: (
      <Dialog open={isOpen} onClose={close} title={title}>
        <Question
          action={() => changeChallenge({ id, to: question })}
          onDone={() => {
            say({ message: done })
            if (question === 'delete') router.push(arenaPage(event, 'challenges'))
          }}
          onClose={close}
          button={button}
          danger={question === 'delete'}
        >
          <p className="text-muted">{text}</p>
          {solved > 0 && (
            <Alert title={`${amount(solved, 'team')} solved it`}>They keep their points.</Alert>
          )}
        </Question>
      </Dialog>
    ),
  }
}

export function BringBackChallenge({ id, title }: { id: number; title: string }) {
  const say = useToast()
  // Back on the board, the challenge has a tile with this ID.
  const isPressedRef = useFocusWhenGone(() => document.getElementById(challengeTile(id)))
  const { run, pending } = useAction(
    changeChallenge,
    () => say({ message: 'The challenge is back as a draft' }),
    ({ message }) => {
      isPressedRef.current = false
      say({ message })
    },
  )
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={pending}
      aria-label={`Bring back ${title}`}
      onClick={() => {
        isPressedRef.current = true
        run({ id, to: 'bring-back' })
      }}
    >
      Bring back
    </Button>
  )
}
