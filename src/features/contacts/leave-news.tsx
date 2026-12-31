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
import { leaveNews } from './actions'

export function LeaveNews() {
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
          text="We deleted your name, email and everything else from it. Only a scrambled code of your email stays, so nobody can put you back by mistake. You can come back any time with the box in one of our forms."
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
      title="No more news?"
      text="You will not hear about future events and hackathons any more. Emails about an event you signed up for still come."
      art={<Yak pose="empty" />}
    >
      <Form
        action={withLink(leaveNews)}
        onDone={() => setHasLeft(true)}
        submit="Leave the list"
        className="w-80"
      >
        <HumanCheck />
      </Form>
    </StateMessage>
  )
}
