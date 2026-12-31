import type { Metadata } from 'next'
import { MyCertificate } from '@/features/certificates/my-certificate'

export const metadata: Metadata = {
  title: 'Your certificate',
  robots: { index: false },
}

export default function MyCertificatePage() {
  return <MyCertificate />
}
