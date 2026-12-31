import type { Metadata, Route } from 'next'
import { ButtonLink } from '@/components/button'
import { StateMessage } from '@/components/layout/state-message'
import { Yak } from '@/components/art/yak'
import { firstFlagsSlug } from '@/features/posts/first-flags'

export const metadata: Metadata = {
  title: 'You found the door',
  description: 'A hidden page of the first CTF of KEC IT Club.',
  robots: { index: false },
}

/** The second flag of the article about CTF. Only its full stop leads here. */
export default function SecretDoorPage() {
  return (
    <div className="page-width section-space">
      <StateMessage
        heading="h1"
        title="You found the door"
        text="No menu leads here, but the link was on the page all the time. Your flag: KEC{every_link_is_a_door}"
        art={<Yak pose="flashlight" />}
      >
        <ButtonLink href={`/blog/${firstFlagsSlug}` as Route}>Back to the article</ButtonLink>
      </StateMessage>
    </div>
  )
}
