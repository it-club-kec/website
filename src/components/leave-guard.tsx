'use client'

import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { formValues, type FormValues } from '@/lib/form-values'
import { beforeBack, type BeforeBack } from '@/lib/go-back'
import { beforeLogOut, loggedOut } from '@/lib/log-out-event'
import { Button } from './button'
import { Dialog } from './dialog'

type Question = { go: () => void; title: string; button: string }
/** Does it at once when everything is saved, and asks first when something would be lost. */
export type LeaveAsker = { ask: (question: Question) => void }

/** What somebody typed before this part of the page worked. Nothing told us about it. */
const typedEarly = (form: HTMLFormElement) =>
  [...form.elements].some((control) => {
    if (control instanceof HTMLTextAreaElement) {
      return control.value !== control.defaultValue.replace(/\r\n?/g, '\n')
    }
    if (!(control instanceof HTMLInputElement) || !control.name) return false
    if (['checkbox', 'radio'].includes(control.type)) {
      return control.checked !== control.defaultChecked
    }
    return ['text', 'number'].includes(control.type) && control.value !== control.defaultValue
  })

const leaving: Question = { title: 'Leave without saving?', button: 'Leave', go: () => {} }

/**
 * Put it inside a `Form`. It asks before somebody leaves with something that is not saved: by a
 * link, by closing the tab, and by "Back" or Esc, and by the browser's own back where it can wait for the answer. "Log out"
 * hears of it and asks by itself.
 * `saved` are the values that were saved last, and null until then. `hasMore` says that the form
 * started with something that is not saved, as after `useEditing` joined two versions.
 * A button that takes the form away, such as "Move to trash", goes through `ask` on the `ref`.
 */
export function LeaveGuard({
  saved,
  hasMore = false,
  isKept = false,
  ref,
}: {
  saved: FormValues | null
  hasMore?: boolean
  /** This device keeps the words, and the form offers them again. */
  isKept?: boolean
  ref?: Ref<LeaveAsker>
}) {
  const mark = useRef<HTMLSpanElement>(null)
  const clean = useRef('')
  const seen = useRef<FormValues | null>(undefined)
  const isEarly = useRef(false)
  const mayLeave = useRef(false)
  const { push } = useRouter()
  const [question, setQuestion] = useState(leaving)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const form = mark.current?.closest('form')
    // Next runs this again for a page that somebody comes back to. What they typed is still not saved.
    if (!form || seen.current === saved) return
    isEarly.current = seen.current === undefined && !saved && typedEarly(form)
    seen.current = saved
    clean.current = JSON.stringify(saved ?? formValues(form))
  }, [saved])

  const isChanged = useCallback(() => {
    const form = mark.current?.closest('form')
    if (!form || mayLeave.current) return false
    return hasMore || isEarly.current || JSON.stringify(formValues(form)) !== clean.current
  }, [hasMore])

  useImperativeHandle(
    ref,
    () => ({
      ask(next) {
        if (!isChanged()) return next.go()
        setQuestion(next)
        setOpen(true)
      },
    }),
    [isChanged],
  )

  useEffect(() => {
    mayLeave.current = false
    const askToLeave = (leave: () => void) => {
      const go = () => {
        mayLeave.current = true
        leave()
      }
      setQuestion({ ...leaving, go })
      setOpen(true)
    }
    const closing = (event: Event) => {
      if (isChanged()) event.preventDefault()
    }
    const over = () => {
      mayLeave.current = true
    }
    const clicked = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null
      const opensHere = link && !link.target && link.origin === location.origin
      const isSamePage = link?.pathname === location.pathname
      const inNewTab = event.ctrlKey || event.metaKey || event.shiftKey
      if (!opensHere || isSamePage || inNewTab || !isChanged()) return
      event.preventDefault()
      event.stopPropagation()
      askToLeave(() => push(link.href as '/dashboard'))
    }
    const backPressed = (event: Event) => {
      if (!isChanged()) return
      event.preventDefault()
      askToLeave((event as BeforeBack).detail.go)
    }
    const goingBack = (event: NavigateEvent) => {
      if (event.navigationType !== 'traverse' || !event.cancelable || !isChanged()) return
      event.preventDefault()
      const { key } = event.destination
      askToLeave(() => window.navigation.traverseTo(key))
    }

    window.addEventListener('beforeunload', closing)
    window.addEventListener(beforeLogOut, closing)
    window.addEventListener(loggedOut, over)
    window.addEventListener(beforeBack, backPressed)
    // On the window, because the links of Next listen further down.
    window.addEventListener('click', clicked, true)
    window.navigation?.addEventListener('navigate', goingBack)
    return () => {
      window.removeEventListener('beforeunload', closing)
      window.removeEventListener(beforeLogOut, closing)
      window.removeEventListener(loggedOut, over)
      window.removeEventListener(beforeBack, backPressed)
      window.removeEventListener('click', clicked, true)
      window.navigation?.removeEventListener('navigate', goingBack)
    }
  }, [push, isChanged])

  return (
    <>
      <span ref={mark} hidden />
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={question.title}
        actions={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Stay here
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setOpen(false)
                question.go()
              }}
            >
              {question.button}
            </Button>
          </>
        }
      >
        {isKept
          ? 'What you changed since the last time you saved stays on this device only. We offer it when you come back.'
          : 'What you changed since the last time you saved is lost.'}
      </Dialog>
    </>
  )
}
