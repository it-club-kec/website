'use client'

import { useEffect, useState } from 'react'
import { Yak } from '@/components/art/yak'
import { ButtonLink } from '@/components/button'
import { Form } from '@/components/form'
import { HumanCheck } from '@/components/human-check'
import { pages } from '@/components/layout/nav'
import { StateMessage } from '@/components/layout/state-message'
import { takeFocus } from '@/features/site/sent'
import { useLinkKey, withLink } from '@/lib/private-link'
import { waitingName, wantNewsAgain } from './actions'

const look = withLink(waitingName)

export function NewsAgain() {
  return <Question key={useLinkKey()} />
}

/** Nothing happens before the button is pressed, because mail programs open links by themselves. */
function Question() {
  const [isBack, setIsBack] = useState(false)
  const [name, setName] = useState<string | null>(null)
  useEffect(() => {
    // Without the name the button still works, and says what is wrong with the link.
    look({}).then(
      (answer) => answer.ok && setName(answer.data.name),
      () => {},
    )
  }, [])
  if (isBack) {
    return (
      <div ref={takeFocus} tabIndex={-1} className="outline-none">
        <StateMessage
          size="page"
          title="You are on the list again"
          text="We will tell you about the next events and hackathons. You can leave with one press in any email."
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
      title="News again?"
      text={`Press the button, and we tell you about future events and hackathons again.${name ? ` The name on our list will be “${name}”.` : ''} Without the button nothing changes.`}
      art={<Yak pose="send" />}
    >
      <Form
        action={withLink(wantNewsAgain)}
        onDone={() => setIsBack(true)}
        submit="Yes, I want news again"
        className="w-80"
      >
        <HumanCheck />
      </Form>
    </StateMessage>
  )
}
