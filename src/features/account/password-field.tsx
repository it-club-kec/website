'use client'

import { type ComponentProps, useLayoutEffect, useRef } from 'react'
import { Field } from '@/components/field'

/** Empties itself when its page is left, because React and the browser both keep that page for later. */
export function PasswordField(props: Omit<ComponentProps<typeof Field>, 'type' | 'ref'>) {
  const input = useRef<HTMLInputElement>(null)

  useLayoutEffect(() => {
    const field = input.current
    const empty = () => {
      if (field) field.value = ''
    }
    addEventListener('pagehide', empty)
    return () => {
      empty()
      removeEventListener('pagehide', empty)
    }
  }, [])

  return <Field {...props} ref={input} type="password" maxLength={200} />
}
