'use client'

import { useRef, useState, type ComponentType } from 'react'
import { Button } from '@/components/button'

type Loaded = {
  CodeForm: ComponentType<{ event: number; takesFocus: boolean }>
  takesFocus: boolean
}

/** A button that brings the form. Most visitors only watch, and the form is a big part of the page. */
export function CodeEntry({ event }: { event: number }) {
  const button = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'closed' | 'loading' | 'failed' | Loaded>('closed')

  async function open() {
    if (state === 'loading') return
    setState('loading')
    try {
      const { CodeForm } = await import('./code-form')
      // Not when the person went on to something else during a slow load.
      const active = document.activeElement
      const takesFocus = active === document.body || Boolean(button.current?.contains(active))
      setState({ CodeForm, takesFocus })
    } catch {
      setState('failed')
    }
  }

  return (
    // As high as the form, so nothing below moves when it comes.
    <div className="grid min-h-35 grid-cols-1 content-center tablet:min-h-19 desktop:w-110">
      {typeof state === 'object' ? (
        <state.CodeForm event={event} takesFocus={state.takesFocus} />
      ) : (
        <div ref={button} className="grid grid-cols-1 gap-2 tablet:justify-items-start">
          <Button data-needs-script loading={state === 'loading'} onClick={open}>
            Enter team code
          </Button>
          <p role="status" className="sr-only">
            {state === 'loading' && 'Loading the form'}
          </p>
          {state === 'failed' && (
            <p role="alert" className="type-body-sm text-danger">
              The form did not load. Check your internet and try again. If it still does not work,
              load the page again.
            </p>
          )}
          <noscript>
            <style>{'[data-needs-script]{display:none!important}'}</style>
            <p>This needs JavaScript. Without it, look for your team in the list.</p>
          </noscript>
        </div>
      )}
    </div>
  )
}
