'use client'

import type { KeyboardEvent } from 'react'
import { Help } from '@/components/field'
import { useField } from '@/components/form-context'
import { cx } from '@/lib/cx'

const looks = { title: 'type-heading-xl', summary: 'type-body-lg text-muted' }

/** One line that grows with its words and looks like the article. Enter goes on to the next part. */
export function GrowingField({
  label,
  name,
  look,
  hint,
  maxLength,
  required,
  value,
  onValue,
}: {
  label: string
  name: string
  look: keyof typeof looks
  hint?: string
  maxLength: number
  required?: boolean
  value: string
  onValue: (value: string) => void
}) {
  const { id, help, aria } = useField({ name, hint })
  function goOn(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    const { form } = event.currentTarget
    const all = [...(form?.querySelectorAll<HTMLElement>('textarea[name], [role=textbox]') ?? [])]
    all[all.indexOf(event.currentTarget) + 1]?.focus()
  }
  const text = cx('col-start-1 row-start-1 min-w-0 wrap-anywhere whitespace-pre-wrap', looks[look])
  return (
    <div className="grid grid-cols-1 gap-1">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {/* The same words below the field give it its height. Not every browser knows `field-sizing`. */}
      <div className="grid grid-cols-[minmax(0,1fr)]">
        <span aria-hidden className={cx(text, 'invisible')}>
          {value || label}{' '}
        </span>
        <textarea
          id={id}
          name={name}
          rows={1}
          maxLength={maxLength}
          required={required}
          placeholder={label}
          value={value}
          onKeyDown={goOn}
          onChange={(event) => onValue(event.target.value.replace(/\s*\n\s*/g, ' '))}
          {...aria}
          className={cx(
            text,
            'resize-none overflow-hidden bg-transparent placeholder:text-muted placeholder:opacity-100 focus-visible:outline-offset-4 aria-invalid:border-b-2 aria-invalid:border-danger',
          )}
        />
      </div>
      <Help {...help} />
    </div>
  )
}
