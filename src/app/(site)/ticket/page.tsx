import type { Metadata } from 'next'
import { Ticket } from '@/features/registration/ticket'

export const metadata: Metadata = {
  title: 'Your QR code',
  robots: { index: false },
}

export default function TicketPage() {
  return <Ticket />
}
