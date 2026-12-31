import type { Metadata } from 'next'
import { ConfirmLink } from '@/features/account/confirm-link'

export const metadata: Metadata = { title: 'Confirm your email', referrer: 'no-referrer' }

export default function ConfirmPage() {
  return <ConfirmLink />
}
