import type { EventSummary, RegistrationState } from '@/features/events/event'

type Event = Pick<EventSummary, 'registration'>

/** The off switch of the whole site closes every event, so no page offers a form that refuses everyone. */
export const withSwitch = <One extends Event>(event: One, isOn: boolean): One =>
  isOn ? event : { ...event, registration: { ...event.registration, closedByHand: true } }

export const canRegister = (state: RegistrationState) => state === 'open' || state === 'closes-soon'
