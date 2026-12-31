import type { Metadata } from 'next'
import { Loader } from '@/components/motion/loader'

export const metadata: Metadata = { title: 'Loader', robots: { index: false } }

/** The loader without an end, to look at it. A real page puts it in `loading.tsx`. */
export default function LoaderPage() {
  return <Loader />
}
