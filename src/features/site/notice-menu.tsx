'use client'

import { useRouter } from 'next/navigation'
import { Menu, type MenuItem } from '@/components/menu'
import { useToast } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'
import { useAction } from '@/lib/use-action'
import { restoreNotice, stopNotice, trashNotice } from './notice-actions'
import type { NoticeStatus } from './notice-words'

/** What else can be done with a notice, in the list and in its form. */
export function NoticeMenu({
  notice: { id, title, status, inTrash = false },
  inEditor = false,
}: {
  notice: { id: number; title: string; status: NoticeStatus; inTrash?: boolean }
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
      () => restoreNotice({ id }),
      () => say({ message: 'The notice is back as a draft' }),
    )
  const trash = () =>
    run(
      () => trashNotice({ id }),
      () => {
        if (inEditor) push('/dashboard/notices')
        say({ message: 'Moved to trash for 30 days', action: { label: 'Undo', onPress: restore } })
      },
    )
  const stop = () =>
    run(
      () => stopNotice({ id }),
      () => say({ message: 'It is a draft again and shows nowhere' }),
    )
  const items: MenuItem[] = inTrash
    ? [{ label: 'Bring back as a draft', icon: 'refresh', onSelect: restore }]
    : [
        ...(status === 'on' || status === 'planned'
          ? [{ label: 'Turn off', icon: 'visibility-off', onSelect: stop } as const]
          : []),
        { label: 'Move to trash', icon: 'delete', danger: true, onSelect: trash },
      ]
  return <Menu label={`More for ${title}`} items={items} />
}
