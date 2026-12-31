'use client'

import { useRef, type ComponentProps } from 'react'
import { cx } from '@/lib/cx'
import { controlLook, Help, type FieldBasics } from './field'
import { useField } from './form-context'
import { Icon } from './icon'

/** The label is read aloud but not shown, as in the design. `onValue` also runs when the cross or Esc clears it. */
export function SearchField({
  label,
  hint,
  error,
  className,
  placeholder = label,
  onValue,
  ...rest
}: FieldBasics & { onValue?: (value: string) => void } & Omit<
    ComponentProps<'input'>,
    keyof FieldBasics | 'id' | 'type' | 'onChange' | 'onKeyDown'
  >) {
  const { id, help, aria } = useField({ name: rest.name, hint, error })
  const input = useRef<HTMLInputElement>(null)

  function clear() {
    if (!input.current) return
    input.current.value = ''
    input.current.focus()
    onValue?.('')
  }

  return (
    <div className={cx('grid content-start gap-2', className)}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <div className="relative">
        <Icon
          name="search"
          size="lg"
          className="pointer-events-none absolute top-3 left-3 text-muted"
        />
        <input
          id={id}
          ref={input}
          type="search"
          enterKeyHint="search"
          placeholder={placeholder}
          onChange={(event) => onValue?.(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Escape' || !event.currentTarget.value) return
            event.preventDefault()
            clear()
          }}
          className={cx(
            controlLook(help.error),
            'peer h-12 px-11 [&::-webkit-search-cancel-button]:appearance-none',
          )}
          {...aria}
          {...rest}
        />
        <button
          type="button"
          aria-label="Clear the search"
          onClick={clear}
          className="absolute top-0.5 right-0.5 grid size-11 place-items-center text-muted peer-placeholder-shown:hidden hover:text-default noscript:hidden active:opacity-64"
        >
          <Icon name="close" size="lg" />
        </button>
      </div>
      <Help {...help} />
    </div>
  )
}
