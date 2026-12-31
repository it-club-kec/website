import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { StaffPostList } from '@/features/posts/staff-list'
import { writers } from '@/features/posts/staff-queries'

export const metadata: Metadata = { title: 'Blog' }
export const instant = false

export default staffPage<PageProps<'/dashboard/blog'>>(writers, async ({ staff, searchParams }) => (
  <StaffPostList kind="article" staff={staff} query={await searchParams} />
))
