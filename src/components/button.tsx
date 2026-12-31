import Link from 'next/link'
import type { ComponentProps, ReactNode } from 'react'
import { cx } from '@/lib/cx'
import { Icon, type IconSize } from './icon'
import type { IconName } from './icon-names'
import { Spinner } from './spinner'

const base =
  'relative inline-flex max-w-full shrink-0 select-none items-center justify-center border text-center wrap-anywhere transition-[background-color,border-color,color,scale] duration-hover active:scale-97 active:duration-press motion-reduce:active:scale-100'

const variants = {
  primary:
    'border-transparent bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed',
  secondary:
    'border-control bg-quiet text-default hover:border-strong hover:bg-quiet-hover active:border-strong active:bg-quiet-pressed',
  ghost: 'border-transparent bg-quiet text-default hover:bg-quiet-hover active:bg-quiet-pressed',
  danger:
    'border-transparent bg-danger-action text-on-danger hover:bg-danger-action-hover active:bg-danger-action-pressed',
}

const off = {
  primary: 'border-transparent bg-disabled text-disabled',
  secondary: 'border-default text-disabled',
  ghost: 'border-transparent text-disabled',
  danger: 'border-transparent bg-disabled text-disabled',
}

const sizes = {
  lg: 'min-h-12 gap-2 px-6 py-2 type-label-lg',
  md: 'min-h-10 gap-2 px-4 py-2 type-label-md touch-target',
  sm: 'min-h-8 gap-1 px-3 py-1 type-label-md touch-target',
}

const squareSizes = { lg: 'size-12', md: 'size-10 touch-target', sm: 'size-8 touch-target' }
const iconSizes: Record<ButtonSize, IconSize> = { lg: 'lg', md: 'md', sm: 'sm' }

export type ButtonVariant = keyof typeof variants
export type ButtonSize = keyof typeof sizes

type Look = {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  iconAfter?: IconName
  className?: string
  children: ReactNode
}

function look(variant: ButtonVariant, size: string, disabled = false, className?: string) {
  return cx(
    base,
    size,
    disabled ? `${off[variant]} pointer-events-none` : variants[variant],
    className,
  )
}

function Content({ size, icon, iconAfter, children }: Look & { size: ButtonSize }) {
  const small = size === 'sm' ? 'sm' : 'md'
  return (
    <>
      {icon && <Icon name={icon} size={small} />}
      {children}
      {iconAfter && <Icon name={iconAfter} size={small} />}
    </>
  )
}

/** `loading` keeps the width and ignores more presses, so nothing is sent twice. */
export function Button({
  variant = 'primary',
  size = 'lg',
  loading = false,
  disabled,
  icon,
  iconAfter,
  className,
  children,
  type = 'button',
  onClick,
  ...rest
}: Look & { loading?: boolean } & Omit<ComponentProps<'button'>, keyof Look>) {
  return (
    <button
      type={loading ? 'button' : type}
      disabled={disabled}
      aria-disabled={loading || undefined}
      aria-busy={loading || undefined}
      className={cx(
        look(variant, sizes[size], disabled, className),
        loading && 'pointer-events-none',
      )}
      {...rest}
      onClick={loading ? undefined : onClick}
    >
      {loading && (
        <span className="absolute inset-0 grid place-items-center">
          <Spinner size={size === 'sm' ? 16 : 20} />
        </span>
      )}
      <span
        className={cx(
          'inline-flex items-center',
          size === 'sm' ? 'gap-1' : 'gap-2',
          loading && 'opacity-0',
        )}
      >
        <Content size={size} icon={icon} iconAfter={iconAfter}>
          {children}
        </Content>
      </span>
    </button>
  )
}

export function ButtonLink({
  variant = 'primary',
  size = 'lg',
  icon,
  iconAfter,
  className,
  children,
  ...rest
}: Look & Omit<ComponentProps<typeof Link>, keyof Look>) {
  return (
    <Link className={look(variant, sizes[size], false, className)} {...rest}>
      <Content size={size} icon={icon} iconAfter={iconAfter}>
        {children}
      </Content>
    </Link>
  )
}

type Square = {
  variant?: ButtonVariant
  size?: ButtonSize
  icon: IconName
  label: string
  className?: string
}

/** `label` is what a screen reader says. */
export function IconButton({
  variant = 'secondary',
  size = 'lg',
  icon,
  label,
  className,
  disabled,
  type = 'button',
  ...rest
}: Square & Omit<ComponentProps<'button'>, keyof Square | 'children'>) {
  return (
    <button
      type={type}
      aria-label={label}
      disabled={disabled}
      className={look(variant, squareSizes[size], disabled, className)}
      {...rest}
    >
      <Icon name={icon} size={iconSizes[size]} />
    </button>
  )
}

export function IconLink({
  variant = 'secondary',
  size = 'lg',
  icon,
  label,
  className,
  ...rest
}: Square & Omit<ComponentProps<typeof Link>, keyof Square | 'children'>) {
  return (
    <Link
      aria-label={label}
      className={look(variant, squareSizes[size], false, className)}
      {...rest}
    >
      <Icon name={icon} size={iconSizes[size]} />
    </Link>
  )
}
