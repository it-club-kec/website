'use client'

import { useEffect, useRef, useState } from 'react'

/** Sets the value from outside of React, and the form hears of it. */
export function writeValue(input: HTMLInputElement, value: string) {
  if (input.value === value) return
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)
  input.dispatchEvent(new Event('input', { bubbles: true }))
}

/**
 * Carries a value that nobody types, such as the ID of a picture. The `Form` hears of a change as
 * from any other field, so its error goes away. The browser is silent when code sets a value, and
 * React ignores an event when it set the value itself. That is why both happen here.
 */
export function HiddenValue({
  name,
  value,
  required,
}: {
  name: string
  value: string
  required?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  // A new default would change the value without a word to the form.
  const [first] = useState(value)
  useEffect(() => {
    if (input.current) writeValue(input.current, value)
  }, [value])
  return (
    <input ref={input} type="text" hidden name={name} defaultValue={first} required={required} />
  )
}
