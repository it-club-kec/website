'use client'

import { useRouter } from 'next/navigation'
import type { RefObject } from 'react'
import type { LeaveAsker } from '@/components/leave-guard'
import { Menu, type MenuItem } from '@/components/menu'
import { useToast } from '@/components/toast'
import type { ActionResult } from '@/lib/action-result'
import { useAction } from '@/lib/use-action'
import { restorePost, trashPost, unpublishPost } from './actions'
import { kindWords, type PostState } from './draft'
import type { PostKind } from './post'

type Moved = { version: number; state: PostState }

/** What else can be done with a guide or an article, in the list and in its editor. */
export function PostMenu({
  post: { id, slug, title, state, isLive, inTrash = false },
  kind,
  mayPublish,
  editor,
  onMoved,
}: {
  post: {
    id: number
    slug: string
    title: string
    state: PostState
    /** On the site at this moment. */
    isLive: boolean
    inTrash?: boolean
  }
  kind: PostKind
  mayPublish: boolean
  /** In the editor it asks before unsaved words are lost, and goes back to the list. */
  editor?: RefObject<LeaveAsker | null>
  /** The editor hears of the new version, or its next save looks like one of somebody else. */
  onMoved?: (now: Moved) => void
}) {
  const say = useToast()
  const { push } = useRouter()
  const { one, path, staffPath } = kindWords[kind]
  const { run } = useAction((work: () => Promise<ActionResult<Moved>>, done: () => void) =>
    work().then((answer) => {
      if (answer.ok) {
        onMoved?.(answer.data)
        done()
      } else say({ message: answer.message })
      return answer
    }),
  )
  const restore = () =>
    run(
      () => restorePost({ id }),
      () => say({ message: `The ${one} is back as a draft` }),
    )
  const trash = () =>
    run(
      () => trashPost({ id }),
      () => {
        if (editor) push(staffPath)
        say({
          message: 'Moved to trash for 30 days',
          action: { label: 'Undo', onPress: restore },
        })
      },
    )
  const askToTrash = () => {
    const question = { title: 'Move to trash without saving?', button: 'Move to trash', go: trash }
    if (editor?.current) editor.current.ask(question)
    else trash()
  }
  const unpublish = () =>
    run(
      () => unpublishPost({ id }),
      () => say({ message: 'It is a draft again and not on the site' }),
    )

  const isTheirs = mayPublish || state !== 'published'
  const items: MenuItem[] = inTrash
    ? [{ label: 'Bring back as a draft', icon: 'refresh', onSelect: restore }]
    : [
        ...(isLive
          ? [
              {
                label: 'Open on the site',
                icon: 'open-in-new',
                href: `${path}/${slug}`,
              } as MenuItem,
            ]
          : []),
        ...(mayPublish && state === 'published'
          ? [
              {
                label: 'Take off the site',
                icon: 'visibility-off',
                onSelect: unpublish,
              } as MenuItem,
            ]
          : []),
        ...(isTheirs
          ? [
              {
                label: 'Move to trash',
                icon: 'delete',
                danger: true,
                onSelect: askToTrash,
              } as MenuItem,
            ]
          : []),
      ]
  return items.length > 0 ? <Menu label={`More for ${title}`} items={items} /> : null
}
