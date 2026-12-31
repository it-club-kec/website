'use client'

import {
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { ActionRow } from '@/components/action-row'
import { Alert } from '@/components/alert'
import { Button } from '@/components/button'
import { FormContext } from '@/components/form-context'
import type { ActionResult } from '@/lib/action-result'
import { useAction } from '@/lib/use-action'

function isFocusLost() {
  const now = document.activeElement
  return !now || now === document.body || now.closest('dialog:not([open])') !== null
}

/**
 * For the content of a `Dialog`, which is new each time the dialog opens. An answer that comes late
 * asks this first, so it never closes the dialog of another line.
 */
export function useStillHere() {
  const here = useRef(true)
  useEffect(() => {
    here.current = true
    return () => void (here.current = false)
  }, [])
  return here
}

/** When a save takes away the button that opened the dialog, the focus goes to `next`. */
export function useFocusAfter(isOpen: boolean, next: () => HTMLElement | null) {
  const opener = useRef<Element>(null)
  // Before the dialog takes the focus.
  useLayoutEffect(() => {
    if (isOpen) opener.current = document.activeElement
  }, [isOpen])
  useEffect(() => {
    if (isOpen || !opener.current || opener.current.isConnected) return
    opener.current = null
    if (isFocusLost()) next()?.focus()
  })
}

/** The same for a button without a dialog that goes away after its press. */
export function useFocusWhenGone(next: () => HTMLElement | null) {
  const isPressed = useRef(false)
  const find = useRef(next)
  useEffect(
    () => () => {
      if (isPressed.current && isFocusLost()) find.current()?.focus()
    },
    [],
  )
  return isPressed
}

/**
 * A button that sends the form but is no submit button. Enter presses the first submit button, so
 * everything that has to be meant is one of these. Give it a new `key` when its meaning changes:
 * then a key that is still held down does nothing.
 */
export function OtherWay({
  onChoose,
  ...look
}: { onChoose: () => void } & Pick<
  ComponentProps<typeof Button>,
  'variant' | 'className' | 'children'
>) {
  return (
    <Button
      {...look}
      loading={useContext(FormContext)?.pending}
      onClick={(event) => {
        onChoose()
        event.currentTarget.form?.requestSubmit()
      }}
    />
  )
}

/** Nothing was saved, and the person has to read why. Takes the focus of a button that went away. */
export function NotSaved({ title, children }: { title: string; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (isFocusLost()) box.current?.focus()
  }, [])
  return (
    <div ref={box} tabIndex={-1}>
      <Alert tone="warning" title={title} live>
        {children}
      </Alert>
    </div>
  )
}

/** The inside of a `Dialog` that asks before one action. */
export function Question<Data>({
  action,
  onDone,
  onClose,
  button,
  danger = false,
  children,
}: {
  action: () => Promise<ActionResult<Data>>
  onDone: () => void
  onClose: () => void
  button: string
  danger?: boolean
  children: ReactNode
}) {
  const here = useStillHere()
  const { run, pending, message } = useAction(action, () => {
    if (here.current) onClose()
    onDone()
  })
  return (
    <>
      {children}
      {message && <Alert tone="danger" title={message} live />}
      <ActionRow>
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} loading={pending} onClick={() => run()}>
          {button}
        </Button>
      </ActionRow>
    </>
  )
}
