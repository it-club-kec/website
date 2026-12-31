'use client'

import { useState } from 'react'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { pages } from '@/components/layout/nav'
import { StateMessage } from '@/components/layout/state-message'
import { takeFocus } from '@/features/site/sent'
import { useLinkKey, withLink } from '@/lib/private-link'
import { leaveJoiningList } from './actions'

export function LeaveList() {
  return <Question key={useLinkKey()} />
}

/** Nothing happens before the button is pressed, because mail programs open links by themselves. */
function Question() {
  const [hasLeft, setHasLeft] = useState(false)
  if (hasLeft) {
    return (
      <div ref={takeFocus} tabIndex={-1} className="outline-none">
        <StateMessage
          size="page"
          title="You left the list"
          text="We deleted your email from it. You can come back any time."
          art={<Yak pose="balloon" />}
        >
          <ButtonLink href={pages.home.href}>Go home</ButtonLink>
        </StateMessage>
      </div>
    )
  }
  return (
    <StateMessage
      size="page"
      title="Leave the list?"
      text="We will delete your email, so you will not hear when joining opens."
      art={<Yak pose="empty" />}
    >
      <Form
        action={withLink(leaveJoiningList)}
        onDone={() => setHasLeft(true)}
        submit="Leave the list"
        className="w-80"
      >
        <HumanCheck />
      </Form>
    </StateMessage>
  )
}
