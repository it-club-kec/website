'use client'

import { Button } from '@/components/button'
import { useToast } from '@/components/toast'

export function CopyLink({ href }: { href: string }) {
  const say = useToast()
  const copy = () =>
    navigator.clipboard.writeText(href).then(
      () => say({ message: 'Link copied' }),
      () => say({ message: `Could not copy. The link is ${href}` }),
    )
  return <Button onClick={copy}>Copy the link</Button>
}
