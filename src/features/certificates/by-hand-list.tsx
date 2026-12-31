'use client'

import { useRef } from 'react'
import { Icon } from '@/components/icon'
import { oneFile } from './addresses'
import { type Status, statusWords } from './group'
import { MarkSent } from './group-buttons'

export type ByHand = {
  id: number
  version: number
  number: string
  name: string
  email: string | null
  status: Status
  gmail: string
  outlook: string
}

const link =
  'inline-flex min-h-10 items-center gap-2 border border-control px-4 type-label-md transition-[background-color,border-color] duration-hover hover:border-strong hover:bg-quiet-hover active:bg-quiet-pressed'

export function ByHandList({ group, people }: { group: number; people: ByHand[] }) {
  const heading = useRef<HTMLHeadingElement>(null)
  return (
    <section className="grid grid-cols-1 gap-4">
      <h2 ref={heading} tabIndex={-1} className="type-heading-sm outline-none">
        {people.length} to send
      </h2>
      <ul className="border-x border-t border-default bg-surface">
        {people.map(({ id, version, number, name, email, status, gmail, outlook }) => (
          <li key={id} className="grid gap-3 border-b border-default p-[min(1rem,4vw)]">
            <div className="wrap-anywhere">
              <h3 className="type-label-lg">{name}</h3>
              <p className="type-body-sm text-muted">
                {email ?? 'No email'}, {number}. {statusWords[status]}
              </p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              {[
                { program: 'Gmail', href: gmail },
                { program: 'Outlook', href: outlook },
              ].map(({ program, href }) => (
                <a
                  key={program}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={link}
                >
                  <Icon name="open-in-new" size="sm" />
                  Open in {program}
                  <span className="sr-only"> for {name}, in a new tab</span>
                </a>
              ))}
              <a href={oneFile(group, id, 'pdf')} download className={link}>
                <Icon name="download" size="sm" />
                PDF<span className="sr-only"> of {name}</span>
              </a>
              <a href={oneFile(group, id, 'draft')} download className={link}>
                <Icon name="mail" size="sm" />
                Draft with the PDF<span className="sr-only"> for {name}</span>
              </a>
              <MarkSent
                id={id}
                version={version}
                name={name}
                onDone={() => heading.current?.focus()}
              />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
