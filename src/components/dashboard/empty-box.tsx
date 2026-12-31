import type { ReactNode } from 'react'
import { Yak } from '../art/yak'
import { StateMessage } from '../layout/state-message'

/** In place of a list that has nothing in it yet. `children` is the button to start with. */
export function EmptyBox({
  title,
  text,
  children,
}: {
  title: string
  text: string
  children?: ReactNode
}) {
  return (
    <div className="grid grid-cols-1 justify-items-center border border-default bg-surface py-[min(4rem,8vw)] wrap-anywhere">
      <StateMessage title={title} text={text} art={<Yak pose="empty" />}>
        {children}
      </StateMessage>
    </div>
  )
}
