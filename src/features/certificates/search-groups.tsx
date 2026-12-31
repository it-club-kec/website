'use client'

import { type ReactNode, useState } from 'react'
import { Alert } from '@/components/alert'
import { SearchField } from '@/components/search-field'
import { useAction } from '@/lib/use-action'
import { findAll } from './actions'
import { FoundList } from './found-list'
import type { Group } from './group'
import { GroupList, GroupRow } from './group-row'
import type { Found } from './queries'

/**
 * Works with Enter. Clearing it brings the list back. What was typed is a name or an email, so it
 * never stands in the address of the page, where logs and the history of the browser would keep it.
 */
export function SearchGroups({ children }: { children: ReactNode }) {
  const [answer, setAnswer] = useState<{ words: string; groups: Group[]; found: Found[] }>()
  const { run, message } = useAction(findAll, setAnswer)
  return (
    <>
      <form
        role="search"
        className="w-full max-w-80"
        onSubmit={(event) => {
          event.preventDefault()
          const words = String(new FormData(event.currentTarget).get('words') ?? '').trim()
          if (words) run({ words })
        }}
      >
        <SearchField
          name="words"
          label="Event, name, email or ID"
          maxLength={200}
          onValue={(value) => {
            if (!value) setAnswer(undefined)
          }}
        />
      </form>
      {message && <Alert tone="danger" title={message} live />}
      <p role="status" className="type-body-md text-muted empty:hidden">
        {answer &&
          (answer.groups.length + answer.found.length === 0
            ? `Nothing matches “${answer.words}”. Try a part of the name, the email or the ID.`
            : `What we found for “${answer.words}”`)}
      </p>
      {!answer && children}
      {answer && answer.groups.length > 0 && (
        <section className="grid gap-4">
          <h2 className="type-heading-sm">Groups</h2>
          <GroupList label="Groups">
            {answer.groups.map((group) => (
              <GroupRow key={group.id} group={group} />
            ))}
          </GroupList>
        </section>
      )}
      {answer && <FoundList found={answer.found} />}
    </>
  )
}
