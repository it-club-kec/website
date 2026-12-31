import Link from 'next/link'
import type { ComponentProps } from 'react'
import { cx } from '@/lib/cx'

const chip =
  'inline-flex min-h-10 max-w-full shrink-0 select-none items-center border px-4 py-1 type-label-md transition-[background-color,border-color,color] duration-hover active:duration-press touch-target'
const on =
  'border-transparent bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed forced-colors:forced-color-adjust-none forced-colors:bg-[SelectedItem]! forced-colors:text-[SelectedItemText]!'
const unselected =
  'border-control bg-quiet text-default hover:border-strong hover:bg-quiet-hover active:border-strong active:bg-quiet-pressed'
const off = 'pointer-events-none border-default bg-disabled text-disabled'

const look = (selected: boolean, disabled?: boolean) =>
  cx(chip, disabled ? off : selected ? on : unselected)

/** Filters something on the same page. */
export function FilterChip({
  selected,
  disabled,
  className,
  ...rest
}: { selected: boolean } & Omit<ComponentProps<'button'>, 'type'>) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      className={cx(look(selected, disabled), className)}
      {...rest}
    />
  )
}

/** The same look for a filter that has its own address. */
export function FilterChipLink({
  selected,
  className,
  ...rest
}: { selected: boolean } & ComponentProps<typeof Link>) {
  return (
    <Link
      aria-current={selected ? 'page' : undefined}
      className={cx(look(selected), className)}
      {...rest}
    />
  )
}

/** For an address that the browser has to load itself, such as a page with other security headers. */
export function FilterChipReload({
  selected,
  className,
  ...rest
}: { selected: boolean } & ComponentProps<'a'>) {
  return (
    <a
      aria-current={selected ? 'page' : undefined}
      className={cx(look(selected), className)}
      {...rest}
    />
  )
}
