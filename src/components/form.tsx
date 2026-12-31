'use client'

import { useContext, useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react'
import type { ActionResult } from '@/lib/action-result'
import { cx } from '@/lib/cx'
import { findMistakes, formValues } from '@/lib/form-values'
import { useAction } from '@/lib/use-action'
import { ActionRow } from './action-row'
import { Alert } from './alert'
import { Button } from './button'
import { FormContext, type HumanChecker } from './form-context'
import { forgetError, placeErrors, type PlacedErrors } from './form-errors'
import type { IconName } from './icon-names'

/**
 * Sends what was typed to a server action as one object. Every error is shown: on the field with
 * the same name, or in the message above the buttons. Nothing typed is lost.
 * Give it a new `key` to start again with empty fields.
 */
export function Form<Input, Data>({
  action,
  onDone,
  submit,
  submitIcon,
  actions,
  extra,
  requestId = false,
  className,
  children,
}: {
  action: (input: Input, humanToken?: string) => Promise<ActionResult<Data>>
  onDone?: (data: Data) => void
  /** Words on one wide button. */
  submit?: string
  submitIcon?: IconName
  /** Instead of `submit`, a row of buttons like in a `Dialog`. One is a `SubmitButton`. */
  actions?: ReactNode
  /** Values nobody types, such as an ID or a version. */
  extra?: Partial<Input>
  /** Adds a `requestId`. It changes when a value does, so sending the same thing twice counts once. */
  requestId?: boolean
  className?: string
  children: ReactNode
}) {
  const form = useRef<HTMLFormElement>(null)
  const message = useRef<HTMLDivElement>(null)
  const humanRef = useRef<HumanChecker>(null)
  const request = useRef<{ id: string; body: string }>(null)
  const isNew = useRef(false)
  const [problem, setProblem] = useState<(PlacedErrors & { title: string }) | null>(null)

  const { run, pending } = useAction(
    async (input: Input) => {
      try {
        return await action(input, await humanRef.current?.take())
      } finally {
        humanRef.current?.reset()
      }
    },
    onDone,
    (refusal) => show(refusal.message, refusal.fields),
  )

  function show(title: string, errors: Record<string, string> = {}) {
    if (!form.current) return
    const placed = placeErrors(form.current, errors)
    const nothingMarked = placed.inMessage.length > 0 && Object.keys(placed.onFields).length === 0
    isNew.current = true
    setProblem({ ...placed, title: nothingMarked ? 'Change this and send it again.' : title })
  }

  function send() {
    if (!form.current || pending) return
    const mistakes = findMistakes(form.current)
    if (Object.keys(mistakes).length > 0) return show('Check the marked fields.', mistakes)
    setProblem(null)
    const values = { ...formValues(form.current), ...extra }
    const body = JSON.stringify(values)
    if (request.current?.body !== body) request.current = { id: crypto.randomUUID(), body }
    // The server checks every value again, so this type is a promise and not a fact.
    run({ ...values, ...(requestId && { requestId: request.current.id }) } as Input)
  }

  function changed(target: EventTarget) {
    request.current = null
    const name = target instanceof Element && target.getAttribute('name')
    if (!name || !problem || !(name in problem.onFields)) return
    const left = forgetError(problem, name)
    setProblem(left && { ...left, title: problem.title })
  }

  // React empties a form after its action. The event is native because React ignores its own then.
  useEffect(() => {
    const element = form.current
    const keep = (event: Event) => event.preventDefault()
    element?.addEventListener('reset', keep)
    return () => element?.removeEventListener('reset', keep)
  }, [])

  // Runs after every render, because the errors appear only when the form stops being busy.
  useEffect(() => {
    if (pending || !isNew.current) return
    isNew.current = false
    const wrong = form.current?.querySelectorAll<HTMLElement>('[aria-invalid=true]') ?? []
    const first = [...wrong].find((field) => !field.closest('[hidden], details:not([open])'))
    const target = first?.matches('fieldset') ? first.querySelector('input') : first
    if (target) target.focus()
    else message.current?.scrollIntoView({ block: 'nearest' })
  })

  const shown = pending ? null : problem
  return (
    <FormContext value={{ errors: shown?.onFields ?? {}, pending, humanRef }}>
      <form
        ref={form}
        action={send}
        noValidate
        onChange={(event) => changed(event.target)}
        className={cx('relative grid grid-cols-[minmax(0,1fr)] gap-6', className)}
      >
        {children}
        <noscript>
          <p>This form needs JavaScript. Turn it on in your browser, then load the page again.</p>
        </noscript>
        <div ref={message} className="empty:hidden">
          {shown && (
            <Alert tone="danger" title={shown.title} live>
              {shown.inMessage.length > 0 && (
                <ul>
                  {shown.inMessage.map(({ words }) => (
                    <li key={words}>{words}</li>
                  ))}
                </ul>
              )}
            </Alert>
          )}
        </div>
        {actions && <ActionRow>{actions}</ActionRow>}
        {submit && (
          <SubmitButton iconAfter={submitIcon} className="w-full">
            {submit}
          </SubmitButton>
        )}
      </form>
    </FormContext>
  )
}

/** Shows that the form is being sent and ignores more presses. */
export function SubmitButton(props: Omit<ComponentProps<typeof Button>, 'type' | 'loading'>) {
  const form = useContext(FormContext)
  if (!form) {
    throw new Error(
      'SubmitButton only works inside a Form. In a Dialog, put the Form inside the Dialog and give the buttons to the Form as `actions`.',
    )
  }
  return <Button {...props} type="submit" loading={form.pending} />
}
