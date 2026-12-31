import type { Block } from '@/lib/blocks'

export type Tone = Extract<Block, { type: 'note' }>['tone']

/** How a note is written, as on GitHub, and its title when the writer gives none. */
export const tones: Record<Tone, { sign: string; title: string }> = {
  info: { sign: 'NOTE', title: 'Good to know' },
  success: { sign: 'TIP', title: 'Tip' },
  warning: { sign: 'WARNING', title: 'Be careful' },
  danger: { sign: 'CAUTION', title: 'Do not do this' },
}

const others: Record<string, Tone> = {
  hint: 'success',
  success: 'success',
  check: 'success',
  done: 'success',
  attention: 'warning',
  danger: 'danger',
  error: 'danger',
  bug: 'danger',
  failure: 'danger',
  ...Object.fromEntries(
    Object.entries(tones).map(([tone, { sign }]) => [sign.toLowerCase(), tone as Tone]),
  ),
}

/** Other apps know more signs than we do. What we do not know is good to know. */
export const toneOf = (sign: string): Tone => {
  const name = sign.toLowerCase()
  return Object.hasOwn(others, name) ? others[name]! : 'info'
}
export const isQuestion = (sign: string) => /^(question|faq|help)$/i.test(sign)
