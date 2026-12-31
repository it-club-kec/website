'use client'

import type { ComponentProps, ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { Help, type FieldBasics, type Option } from './field'
import { useField } from './form-context'
import { Icon } from './icon'

/* With forced colors the browser draws the control, because a fill would be invisible. */
const box =
  'peer absolute inset-0 appearance-none border transition-[background-color,border-color] duration-toggle enabled:cursor-pointer disabled:border-default forced-colors:appearance-auto'
const empty =
  'bg-surface enabled:group-hover:border-strong enabled:group-active:border-strong enabled:group-active:bg-quiet-pressed'
const checked =
  'checked:border-transparent checked:bg-primary enabled:checked:group-hover:border-transparent enabled:checked:group-hover:bg-primary-hover enabled:checked:group-active:border-transparent enabled:checked:group-active:bg-primary-pressed disabled:checked:border-default disabled:checked:bg-disabled'
const mark =
  'pointer-events-none relative text-on-primary opacity-0 transition-opacity duration-toggle peer-checked:opacity-100 peer-disabled:text-disabled forced-colors:hidden'
const row = 'group flex min-h-12 items-start gap-3 py-3 has-disabled:text-disabled'

type Input = Omit<ComponentProps<'input'>, keyof FieldBasics | 'id' | 'type' | 'size'>

/** Alone it sends true or false. With a `value`, the ticked ones of the same name are a list. `mixed` is for "some of them", like the box above a list. */
export function Checkbox({
  label,
  hint,
  error,
  className,
  mixed = false,
  ...rest
}: Omit<FieldBasics, 'label'> & { label: ReactNode; mixed?: boolean } & Input) {
  const { help, aria } = useField({ name: rest.name, hint, error })
  return (
    <div className={className}>
      <label className={row}>
        <span className="relative grid size-6 shrink-0 place-items-center">
          <input
            type="checkbox"
            ref={(input) => {
              if (input) input.indeterminate = mixed
            }}
            className={cx(
              box,
              checked,
              'indeterminate:border-transparent indeterminate:bg-primary',
              help.error
                ? 'border-danger bg-surface shadow-[inset_0_0_0_1px_var(--kec-status-danger-fg)]'
                : cx(empty, 'border-control'),
            )}
            {...aria}
            {...rest}
          />
          <Icon
            name={mixed ? 'remove' : 'check'}
            className={cx(mark, 'peer-indeterminate:opacity-100')}
          />
        </span>
        <span className="min-w-0">{label}</span>
      </label>
      <div className="-mt-1 pb-3 empty:hidden">
        <Help {...help} />
      </div>
    </div>
  )
}

/** For something that changes at once. If it waits for Save, use a `Checkbox`. */
export function Switch({
  label,
  hint,
  error,
  className,
  ...rest
}: FieldBasics & Omit<Input, 'value'>) {
  const { help, aria } = useField({ name: rest.name, hint, error })
  return (
    <div className={className}>
      <label className={row}>
        <span className="relative h-6 w-11 shrink-0">
          <input
            type="checkbox"
            role="switch"
            className={cx(box, checked, empty, 'border-control')}
            {...aria}
            {...rest}
          />
          <span className="pointer-events-none absolute top-1 left-1 size-4 bg-(--kec-fg-muted) transition-[translate,background-color] duration-toggle peer-checked:translate-x-5 peer-checked:bg-(--kec-action-primary-fg) peer-disabled:bg-(--kec-fg-disabled) forced-colors:hidden motion-reduce:transition-[background-color]" />
        </span>
        <span className="min-w-0">{label}</span>
      </label>
      <div className="-mt-1 pb-3 empty:hidden">
        <Help {...help} />
      </div>
    </div>
  )
}

function Group({
  label,
  hint,
  error,
  name,
  required,
  className,
  role,
  children,
}: FieldBasics & { role?: 'radiogroup'; children: ReactNode }) {
  const { help, aria } = useField({ name, hint, error })
  return (
    <fieldset
      role={role}
      aria-required={role && required}
      data-needs-one={!role && required ? name : undefined}
      className={cx('min-w-0', className)}
      {...aria}
    >
      <legend className="mb-2 type-label-md">{label}</legend>
      {children}
      <div className="mt-2 empty:hidden">
        <Help {...help} />
      </div>
    </fieldset>
  )
}

type Choices = FieldBasics & { options: readonly Option[] }

/** `cards` shows a description under each name. `columns` puts them side by side on a computer. */
export function RadioGroup({
  options,
  look = 'list',
  columns = false,
  value,
  defaultValue,
  onChange,
  ...rest
}: Omit<Choices, 'options'> & {
  options: readonly (Option & { disabled?: boolean })[]
  look?: 'list' | 'cards'
  columns?: boolean
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
}) {
  const input = (option: Option & { disabled?: boolean }, className: string) => (
    <input
      type="radio"
      name={rest.name}
      value={option.value}
      required={rest.required}
      disabled={option.disabled}
      checked={value === undefined ? undefined : value === option.value}
      defaultChecked={value === undefined ? defaultValue === option.value : undefined}
      onChange={(event) => onChange?.(event.target.value)}
      className={className}
    />
  )
  return (
    <Group {...rest} role="radiogroup">
      {look === 'cards' ? (
        <div className={cx('grid grid-cols-1 gap-4', columns && 'tablet:grid-cols-3')}>
          {options.map((option) => (
            <label
              key={option.value}
              className="relative flex items-center gap-3 border border-default bg-surface px-4 py-3 transition-[background-color,border-color] duration-hover has-enabled:cursor-pointer has-enabled:hover:border-strong has-enabled:active:bg-quiet-pressed has-disabled:text-disabled has-checked:border-strong has-checked:bg-subtle has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--kec-border-focus)"
            >
              {input(option, 'peer sr-only')}
              <span className="grid min-w-0 flex-1 wrap-anywhere">
                <span className="type-label-lg">{option.label}</span>
                {option.description && (
                  <span className={option.disabled ? undefined : 'text-muted'}>
                    {option.description}
                  </span>
                )}
              </span>
              <Icon
                name="check-circle-fill"
                size="lg"
                className="opacity-0 transition-opacity duration-toggle peer-checked:opacity-100"
              />
            </label>
          ))}
        </div>
      ) : (
        <div className="-mt-1 -mb-3">
          {options.map((option) => (
            <label key={option.value} className={row}>
              <span className="relative grid size-6 shrink-0 place-items-center">
                {input(option, cx(box, checked, empty, 'rounded-full border-control'))}
                <span className={cx(mark, 'size-2.5 rounded-full bg-current')} />
              </span>
              <span className="min-w-0">
                {option.label}
                {option.description && (
                  <span className="block type-body-sm text-muted">{option.description}</span>
                )}
              </span>
            </label>
          ))}
        </div>
      )}
    </Group>
  )
}

/** Chips to pick from in a form. `single` allows one, otherwise it sends a list. */
export function ChipGroup({
  options,
  single = false,
  defaultValue = [],
  onChange,
  ...rest
}: Choices & {
  single?: boolean
  defaultValue?: string | readonly string[]
  onChange?: (value: string, selected: boolean) => void
}) {
  const chosen = [defaultValue].flat()
  return (
    <Group {...rest} role={single ? 'radiogroup' : undefined}>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="relative inline-flex min-h-10 max-w-full cursor-pointer items-center border border-control bg-quiet px-4 py-2 type-label-md wrap-anywhere transition-[background-color,border-color,color] duration-hover select-none hover:border-strong hover:bg-quiet-hover active:bg-quiet-pressed has-checked:border-transparent has-checked:bg-primary has-checked:text-on-primary has-checked:hover:border-transparent has-checked:hover:bg-primary-hover has-checked:active:bg-primary-pressed forced-colors:has-checked:forced-color-adjust-none forced-colors:has-checked:bg-[SelectedItem]! forced-colors:has-checked:text-[SelectedItemText]! has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--kec-border-focus) touch-target"
          >
            <input
              type={single ? 'radio' : 'checkbox'}
              name={rest.name}
              value={option.value}
              required={single && rest.required}
              defaultChecked={chosen.includes(option.value)}
              onChange={(event) => onChange?.(option.value, event.target.checked)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </Group>
  )
}
