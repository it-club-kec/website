'use client'

import { type ReactNode, useSyncExternalStore } from 'react'
import { AccountPage } from './account-page'

const subscribe = (changed: () => void) => {
  addEventListener('hashchange', changed)
  return () => removeEventListener('hashchange', changed)
}

/** What stands after "#" in a link from our emails. Null on the server, which never sees that part. */
export function useEmailLink() {
  const hash = useSyncExternalStore(
    subscribe,
    () => location.hash,
    () => null,
  )
  if (hash === null) return null
  const values = new URLSearchParams(hash.slice(1))
  return { type: values.get('type') ?? '', token: values.get('token') ?? '' }
}

export function OldLink({ text, children }: { text: string; children: ReactNode }) {
  return (
    <AccountPage
      title="Link expired"
      text={text}
      pose="expired"
      wide
      says="Links in our emails work once."
    >
      <div className="flex flex-wrap gap-4">{children}</div>
    </AccountPage>
  )
}
