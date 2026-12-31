import type { ComponentProps } from 'react'
import { ButtonLink } from '@/components/button'
import { AnyLink } from '@/components/cards/any-link'

const Look = (props: ComponentProps<typeof ButtonLink>) => (
  <ButtonLink variant="secondary" icon="brand-discord" {...props} />
)

/** `href` is the address staff wrote in the settings. */
export const DiscordButton = ({ href }: { href: string }) => (
  <AnyLink as={Look} href={href}>
    Join our Discord
  </AnyLink>
)
