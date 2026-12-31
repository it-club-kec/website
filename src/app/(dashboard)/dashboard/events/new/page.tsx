import type { Metadata } from 'next'
import { staffPage } from '@/components/dashboard/staff-page'
import { NewEventForm } from '@/features/events/event-form'

export const metadata: Metadata = { title: 'New event' }
export const instant = false

export default staffPage({ right: 'events' }, () => <NewEventForm />)
