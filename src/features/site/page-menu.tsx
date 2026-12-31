'use client'

import type { Route } from 'next'
import { useRouter } from 'next/navigation'
import { Menu, type MenuItem } from '@/components/menu'
import { useToast } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'
import { useAction } from '@/lib/use-action'
import { restorePage, trashPage, unpublishPage } from './page-actions'
import type { PageState } from './page-words'

/** What else can be done with a written page, in the list and in its editor. */
export function PageMenu({
  page: { id, slug, title, state, inTrash = false },
  inEditor = false,
}: {
  page: { id: number; slug: string; title: string; state: PageState; inTrash?: boolean }
  inEditor?: boolean
}) {
  const say = useToast()
  const { push } = useRouter()
  const { run } = useAction((work: () => Promise<ActionResult<unknown>>, done: () => void) =>
    work().then((answer) => {
      if (answer.ok) done()
      else say({ message: answer.message })
      return answer
    }),
  )
  const restore = () =>
    run(
      () => restorePage({ id }),
      () => say({ message: 'The page is back as a draft' }),
    )
  const trash = () =>
    run(
      () => trashPage({ id }),
      () => {
        if (inEditor) push('/dashboard/pages')
        say({ message: 'Moved to trash for 30 days', action: { label: 'Undo', onPress: restore } })
      },
    )
  const unpublish = () =>
    run(
      () => unpublishPage({ id }),
      () => say({ message: 'It is a draft again and not on the site' }),
    )
  const items: MenuItem[] = inTrash
    ? [{ label: 'Bring back as a draft', icon: 'refresh', onSelect: restore }]
    : [
        ...(state === 'published'
          ? ([
              { label: 'Open on the site', icon: 'open-in-new', href: `/${slug}` as Route },
              { label: 'Take off the site', icon: 'visibility-off', onSelect: unpublish },
            ] satisfies MenuItem[])
          : []),
        { label: 'Move to trash', icon: 'delete', danger: true, onSelect: trash },
      ]
  return <Menu label={`More for ${title}`} items={items} />
}
