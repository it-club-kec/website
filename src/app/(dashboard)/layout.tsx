import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { RootDocument } from '@/app/root-document'
import { ToastProvider } from '@/components/toast'
import { baseMetadata, baseViewport } from '../metadata'

export const metadata: Metadata = { ...baseMetadata, robots: { index: false } }
export const viewport = baseViewport
export const instant = false

export default async function StaffLayout({ children }: LayoutProps<'/'>) {
  const nonce = (await headers()).get('x-nonce') ?? undefined
  return (
    <RootDocument nonce={nonce}>
      <ToastProvider>{children}</ToastProvider>
    </RootDocument>
  )
}
