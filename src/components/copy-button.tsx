'use client'

import { useEffect, useState } from 'react'
import { cx } from '@/lib/cx'
import { IconButton, type ButtonSize, type ButtonVariant } from './button'
import type { IconName } from './icon-names'

const words = { ready: '', copied: 'Copied', failed: 'Could not copy. Select the text instead.' }

/**
 * Shows a check for two seconds. `label` says what it copies, such as "Copy the certificate ID".
 * The answer stands before the button, or after it with `wordsAfter`: choose the side where nothing has to move.
 */
export function CopyButton({
  text,
  label = 'Copy',
  variant = 'ghost',
  size = 'md',
  icon = 'content-copy',
  wordsAfter = false,
}: {
  text: string
  label?: string
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: IconName
  wordsAfter?: boolean
}) {
  const [state, setState] = useState<keyof typeof words>('ready')

  useEffect(() => {
    if (state === 'ready') return
    const timer = setTimeout(() => setState('ready'), 2_000)
    return () => clearTimeout(timer)
  }, [state])

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setState('copied')
    } catch {
      setState('failed')
    }
  }

  return (
    <span className={cx('inline-flex items-center gap-2', wordsAfter && 'flex-row-reverse')}>
      <span role="status" className={state === 'ready' ? 'sr-only' : 'type-label-md'}>
        {words[state]}
      </span>
      <IconButton
        variant={variant}
        size={size}
        icon={state === 'copied' ? 'check' : icon}
        label={label}
        onClick={copy}
      />
    </span>
  )
}
