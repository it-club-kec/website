'use client'

import { useState, type ReactNode } from 'react'
import { Alert } from '@/components/alert'
import { SearchField } from '@/components/search-field'
import { useAction } from '@/lib/use-action'
import { findPeople } from './actions'
import type { Filter } from './contact'
import { ContactTable } from './contact-table'
import type { ListedContact } from './queries'

type Answer = { words: string; people: ListedContact[]; total: number }

/** Works with Enter, inside the filter that is chosen. Clearing it brings the list back. */
export function SearchPeople({
  show,
  buttons,
  children,
}: {
  show: Filter
  buttons: ReactNode
  children: ReactNode
}) {
  const [answer, setAnswer] = useState<Answer>()
  const { run, message } = useAction(findPeople, setAnswer)
  const says = ({ words, people, total }: Answer) => {
    if (!total) return `Nobody matches “${words}” here. Try another word or another group.`
    if (total > people.length) return `The first ${people.length} of ${total} for “${words}”`
    return `${total} found for “${words}”`
  }
  return (
    <>
      <div className="flex flex-col gap-4 tablet:flex-row tablet:items-center tablet:justify-between">
        <form
          role="search"
          data-tour="contact-list"
          className="w-full tablet:max-w-80"
          onSubmit={(event) => {
            event.preventDefault()
            const words = String(new FormData(event.currentTarget).get('words') ?? '').trim()
            if (words) run({ show, words })
            else setAnswer(undefined)
          }}
        >
          <SearchField
            label="Name, email, college or class"
            name="words"
            maxLength={100}
            autoComplete="off"
            onValue={(value) => {
              if (!value) setAnswer(undefined)
            }}
          />
        </form>
        {buttons}
      </div>
      {message && <Alert tone="danger" title={message} live />}
      <p role="status" className="type-body-md text-muted empty:hidden">
        {answer && says(answer)}
      </p>
      {!answer && children}
      {answer && answer.people.length > 0 && <ContactTable people={answer.people} />}
    </>
  )
}
