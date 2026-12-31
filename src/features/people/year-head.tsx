'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { Badge } from '@/components/badge'
import { Button, ButtonLink } from '@/components/button'
import { Dialog } from '@/components/dialog'
import { Menu, type MenuItem } from '@/components/menu'
import { useToast } from '@/components/toast'
import { useAction } from '@/lib/use-action'
import { removeYear, showYear } from './staff-actions'
import type { StaffYear } from './team-words'

type Ask = 'show' | 'hide' | 'remove'

/** What this year is, and what can be done with it. `newest` is the year that is /team now. */
export function YearHead({ year, newest }: { year: StaffYear; newest?: StaffYear }) {
  const say = useToast()
  const { push } = useRouter()
  const { id, slug, name, isLive, version, people } = year
  const [open, setOpen] = useState(false)
  const [asked, setAsked] = useState<Ask>('show')
  const ask = (what: Ask) => {
    setAsked(what)
    setOpen(true)
  }
  const isMain = isLive && newest?.slug === slug
  const becomesMain = !newest || slug > newest.slug
  const path = isMain ? '/team' : `/team/${slug}`

  const words = {
    show: {
      title: `Show ${name} to everybody?`,
      text: !becomesMain
        ? `This team gets the page /team/${slug}.`
        : newest
          ? `This team becomes the page /team. The team of ${newest.name} stays on /team/${newest.slug}.`
          : 'This team becomes the page /team.',
      button: 'Put on the site',
      done: `The team of ${name} is on the site`,
      run: () => showYear({ id, version, show: true }),
    },
    hide: {
      title: `Take ${name} off the site?`,
      text: isMain
        ? 'It becomes a draft. The page /team then shows the year before.'
        : 'It becomes a draft that visitors do not see.',
      button: 'Take off the site',
      done: `The team of ${name} is a draft again`,
      run: () => showYear({ id, version, show: false }),
    },
    remove: {
      title: `Delete the draft ${name}?`,
      text: 'Its list of roles is gone for good. The people stay, with their other years.',
      button: 'Delete the draft',
      done: `The draft ${name} is deleted`,
      run: () => removeYear({ id }),
    },
  }[asked]
  const { run, pending, message } = useAction(words.run, () => {
    setOpen(false)
    say({ message: words.done })
    if (asked === 'remove') push('/dashboard/team')
  })

  const items: MenuItem[] = isLive
    ? [
        { label: 'Open on the site', icon: 'open-in-new', href: path as Route },
        { label: 'Take off the site', icon: 'visibility-off', onSelect: () => ask('hide') },
      ]
    : [{ label: 'Delete this draft', icon: 'delete', danger: true, onSelect: () => ask('remove') }]

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Badge tone={isLive ? 'success' : 'warning'}>{isLive ? 'On the site' : 'Draft'}</Badge>
      <p className="min-w-0 grow type-body-sm text-muted">
        {isLive ? `This is the page ${path}.` : 'Visitors do not see this year.'}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {people > 1 && (
          <ButtonLink href={`/dashboard/team/order/${slug}` as Route} variant="secondary" size="md">
            Change the order
          </ButtonLink>
        )}
        {!isLive && people > 0 && (
          <Button size="md" onClick={() => ask('show')}>
            Put on the site
          </Button>
        )}
        <Menu label={`More for ${name}`} items={items} />
      </div>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={words.title}
        actions={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Not yet
            </Button>
            <Button
              variant={asked === 'remove' ? 'danger' : 'primary'}
              loading={pending}
              onClick={() => run()}
            >
              {words.button}
            </Button>
          </>
        }
      >
        <p className="text-muted">{words.text}</p>
        <p role="alert" className="text-danger empty:hidden">
          {!pending && message}
        </p>
      </Dialog>
    </div>
  )
}
