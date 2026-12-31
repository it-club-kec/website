'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { CopyButton } from '@/components/copy-button'
import { Form } from '@/components/form'
import { startSecondStep } from './actions'
import { CodeForm } from './code-form'
import { PasswordField } from './password-field'

/** The secret comes only after the press, is shown once and is forgotten when the page is left. */
export function AppSetUp({ next }: { next: string }) {
  const [app, setApp] = useState<{ picture: string; secret: string } | null>(null)
  const picture = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => () => setApp(null), [])
  // The form that had the focus is gone now.
  useEffect(() => picture.current?.focus(), [app])

  if (!app) {
    return (
      <>
        <ol className="grid list-decimal gap-2 pl-5">
          <li>Install an authenticator app on your phone, if you have none. Any of them works.</li>
          <li>Write your password and press the button. We show a picture.</li>
          <li>Scan the picture with the app. From then on it shows a new code every 30 seconds.</li>
        </ol>
        <Form
          action={startSecondStep}
          onDone={setApp}
          submit="Show the picture"
          submitIcon="arrow-forward"
        >
          <PasswordField
            label="Your password"
            name="password"
            hint="So nobody else can do this on your computer."
            autoComplete="current-password"
            required
          />
        </Form>
      </>
    )
  }
  return (
    <div ref={picture} tabIndex={-1} className="grid gap-6 outline-none">
      {/* eslint-disable-next-line @next/next/no-img-element -- a drawing made for this one person */}
      <img
        src={app.picture}
        width={200}
        height={200}
        alt="QR code for your authenticator app"
        data-theme="light"
        className="justify-self-start border border-default bg-surface"
      />
      <div className="grid gap-1">
        <p>No camera? Type this key into the app instead.</p>
        <p className="flex items-center gap-2 border border-default bg-surface px-3 py-1">
          <span className="min-w-0 flex-1 type-code wrap-anywhere">{app.secret}</span>
          <CopyButton text={app.secret} label="Copy the key" />
        </p>
      </div>
      <CodeForm next={next} />
    </div>
  )
}
