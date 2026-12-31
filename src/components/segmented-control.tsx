import { cx } from '@/lib/cx'
import type { Option } from './field'

/** Two to four short choices, exactly one is on. It is a radio group, so the arrow keys work. */
export function SegmentedControl({
  label,
  name,
  options,
  value,
  defaultValue = options[0]?.value,
  onChange,
  className,
}: {
  label: string
  name: string
  options: readonly Option[]
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  className?: string
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cx('inline-flex max-w-full flex-wrap border border-control bg-surface', className)}
    >
      {options.map((option) => (
        <label
          key={option.value}
          className="relative -my-px inline-flex h-10 flex-1 cursor-pointer items-center justify-center px-4 type-label-md whitespace-nowrap transition-[background-color,color] duration-hover select-none first:-ml-px last:-mr-px hover:bg-quiet-hover active:bg-quiet-pressed has-checked:bg-primary has-checked:text-on-primary has-checked:hover:bg-primary-hover has-checked:active:bg-primary-pressed forced-colors:has-checked:forced-color-adjust-none forced-colors:has-checked:bg-[SelectedItem]! forced-colors:has-checked:text-[SelectedItemText]! has-focus-visible:z-1 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-(--kec-border-focus) touch-target"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === undefined ? undefined : value === option.value}
            defaultChecked={value === undefined ? defaultValue === option.value : undefined}
            onChange={onChange && ((event) => onChange(event.target.value))}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  )
}
