'use client'

import type { ComponentProps, ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { useField } from './form-context'
import { Icon } from './icon'

/** The same for every part of a form. Inside a `Form`, errors from the server arrive by `name`. */
export type FieldBasics = {
  label: string
  name: string
  hint?: string
  error?: string
  required?: boolean
  className?: string
}

export type Option = { value: string; label: string; description?: string }

export function Help({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  if (error) {
    return (
      <p id={id} className="flex gap-1 type-body-sm text-danger">
        <Icon name="error-fill" />
        {error}
      </p>
    )
  }
  return hint ? (
    <p id={id} className="type-body-sm wrap-anywhere text-muted">
      {hint}
    </p>
  ) : null
}

/** The thicker error border takes its extra pixel from the padding, so the words stay still. */
export const controlLook = (error?: string) =>
  cx(
    'w-full min-w-0 appearance-none bg-surface type-body-md text-default transition-[border-color] duration-hover placeholder:text-subtle placeholder:opacity-100 focus-visible:-outline-offset-1 disabled:border-default disabled:bg-disabled disabled:text-disabled',
    error ? 'border-2 border-danger' : 'border border-control enabled:hover:border-strong',
  )
const sidePadding = (error?: string) => (error ? 'px-[11px]' : 'px-3')

const nativeDate =
  '[&::-webkit-calendar-picker-indicator]:cursor-pointer [&::-webkit-date-and-time-value]:text-start'

function Shell({
  id,
  label,
  help,
  className,
  children,
}: {
  id: string
  label: string
  help: ComponentProps<typeof Help>
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cx('group grid content-start gap-2', className)}>
      <label htmlFor={id} className="type-label-md group-has-disabled:text-disabled">
        {label}
      </label>
      {children}
      <Help {...help} />
    </div>
  )
}

export function Field({
  label,
  hint,
  error,
  className,
  ...rest
}: FieldBasics & Omit<ComponentProps<'input'>, keyof FieldBasics | 'id'>) {
  const { id, help, aria } = useField({ name: rest.name, hint, error })
  return (
    <Shell id={id} label={label} help={help} className={className}>
      <input
        id={id}
        className={cx(controlLook(help.error), sidePadding(help.error), 'h-12', nativeDate)}
        {...aria}
        {...rest}
      />
    </Shell>
  )
}

export function TextArea({
  label,
  hint,
  error,
  className,
  rows = 4,
  ...rest
}: FieldBasics & Omit<ComponentProps<'textarea'>, keyof FieldBasics | 'id'>) {
  const { id, help, aria } = useField({ name: rest.name, hint, error })
  return (
    <Shell id={id} label={label} help={help} className={className}>
      <textarea
        id={id}
        rows={rows}
        className={cx(
          controlLook(help.error),
          sidePadding(help.error),
          help.error ? 'py-[10px]' : 'py-[11px]',
          'block min-h-12 resize-y',
        )}
        {...aria}
        {...rest}
      />
    </Shell>
  )
}

/** `placeholder` is the first, empty choice. It is left out when a required list already has a value. */
export function Select({
  label,
  hint,
  error,
  className,
  options,
  placeholder = 'Choose one',
  ...rest
}: FieldBasics & { options: readonly Option[]; placeholder?: string } & Omit<
    ComponentProps<'select'>,
    keyof FieldBasics | 'id' | 'children' | 'multiple' | 'size'
  >) {
  const { id, help, aria } = useField({ name: rest.name, hint, error })
  const canBeEmpty = !rest.required || !(rest.value ?? rest.defaultValue)
  return (
    <Shell id={id} label={label} help={help} className={className}>
      <div className="relative">
        <select
          id={id}
          className={cx(
            controlLook(help.error),
            help.error ? 'pr-[43px] pl-[11px]' : 'pr-11 pl-3',
            'h-12 cursor-pointer truncate has-[option[value=""]:checked]:text-subtle disabled:cursor-default',
          )}
          {...aria}
          {...rest}
        >
          {canBeEmpty && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value} className="bg-raised text-default">
              {option.label}
            </option>
          ))}
        </select>
        <Icon
          name="keyboard-arrow-down"
          size="lg"
          className="pointer-events-none absolute top-3 right-3 group-has-disabled:text-disabled"
        />
      </div>
    </Shell>
  )
}
