import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } }

/** A real address whose content is gone, like a deleted event. Next draws such a page in the browser only. */
export default function GonePage() {
  notFound()
}
