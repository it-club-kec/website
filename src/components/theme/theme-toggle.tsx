'use client'

import { cx } from '@/lib/cx'
import { Icon } from '../icon'
import { themeKey } from './theme-script'

/** The script in the page head listens for this event. Other tabs get the same one from the browser. */
function changeTheme() {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
  try {
    localStorage.setItem(themeKey, next)
  } catch {
    // Storage can be switched off. The choice then lasts until the page closes.
  }
  dispatchEvent(new StorageEvent('storage', { key: themeKey, newValue: next }))
}

const half = 'grid size-7 place-items-center transition-colors duration-hover'

/** Which half is on comes from CSS alone, so it is right in the first paint. `small` shows only the other half. */
export function ThemeToggle({ small, className }: { small?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={changeTheme}
      className={cx(
        'group flex shrink-0 touch-target',
        !small && 'border border-strong bg-surface p-[3px]',
        className,
      )}
    >
      <span className="sr-only dark:hidden">Use dark theme</span>
      <span className="sr-only not-dark:hidden">Use light theme</span>
      <span
        className={`${half} ${small ? 'not-dark:hidden' : ''} not-dark:bg-brand not-dark:text-on-brand dark:text-muted dark:group-hover:bg-quiet-hover dark:group-active:bg-quiet-pressed`}
      >
        <Icon name="light-mode" />
      </span>
      <span
        className={`${half} ${small ? 'dark:hidden' : ''} dark:bg-brand dark:text-on-brand not-dark:text-muted not-dark:group-hover:bg-quiet-hover not-dark:group-active:bg-quiet-pressed`}
      >
        <Icon name="dark-mode" />
      </span>
    </button>
  )
}
