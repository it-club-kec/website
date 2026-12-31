import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { staffPage } from '@/components/dashboard/staff-page'
import { anyStaff } from '@/lib/auth/staff'

export const metadata: Metadata = { title: 'Page not found' }
export const instant = false

/** The prebuilt 404 page has no nonce, so its scripts would not run here. */
export default staffPage(anyStaff, () => notFound())
