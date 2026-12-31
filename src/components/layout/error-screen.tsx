import type { ReactNode } from 'react'
import { StateMessage } from './state-message'

export const errorScreens = {
  'not-found': { title: 'Wrong turn', text: 'This page moved or never existed.' },
  broken: { title: 'Something broke', text: 'This is our mistake, not yours. Please try again.' },
  'short-break': { title: 'Back soon', text: 'We are putting something new online.' },
  offline: { title: 'No connection', text: 'Check your internet, then try again.' },
  'not-allowed': { title: 'Page locked', text: 'Your account cannot open this page.' },
  'logged-out': { title: 'Logged out', text: 'You were away for a while.' },
  'old-link': { title: 'Link expired', text: 'Ask for a new one and use it soon.' },
  'too-many-tries': { title: 'Slow down', text: 'Wait one minute, then try again.' },
}

/** The words of "8 Error pages" in Figma. `children` are the buttons, main one first. */
export function ErrorScreen({
  kind,
  art,
  heading,
  children,
}: {
  kind: keyof typeof errorScreens
  art?: ReactNode
  heading?: 'h1' | 'h2'
  children: ReactNode
}) {
  return (
    <StateMessage size="page" heading={heading} art={art} {...errorScreens[kind]}>
      {children}
    </StateMessage>
  )
}
