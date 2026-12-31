import type { Metadata } from 'next'
import { CancelSeat } from '@/features/registration/cancel-seat'

export const metadata: Metadata = {
  title: 'Give your place back',
  robots: { index: false },
}

export default function CancelSeatPage() {
  return <CancelSeat />
}
