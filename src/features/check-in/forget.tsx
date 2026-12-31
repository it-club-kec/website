'use client'

import { useEffect, useEffectEvent } from 'react'
import { useToast } from '@/components/toast'
import { amount } from '@/lib/time'
import { atOnce } from './schema'
import { sendScans } from './send-scans'
import { eventsWithScans, forgetLists, forgetScans, waitingScans } from './store'

const waits = 'Check-ins wait on this phone.'

/** Also for an event in the trash, which has no check-in page any more. */
async function sendAll(event: number) {
  let saved = 0
  let lost = 0
  for (;;) {
    const scans = (await waitingScans(event)).slice(0, atOnce)
    if (scans.length === 0) return { saved, lost }
    const answer = await sendScans(event, scans)
    if (!answer?.ok) return { saved, lost, refusal: answer?.problem ?? 'offline' }
    await forgetScans(scans)
    lost += answer.data.lost.length
    saved += scans.filter(({ undo }) => !undo).length - answer.data.lost.length
  }
}

/**
 * A browser cannot delete anything while its pages are closed, so other pages clean up after an event
 * and send the check-ins that still wait here. `everything` is for the login page.
 */
export function ForgetCheckIns({ everything = false }: { everything?: boolean }) {
  const say = useToast()
  const clean = useEffectEvent(async () => {
    await forgetLists({ everything })
    // The check-in page sends its own.
    const events = (await eventsWithScans()).filter(
      (event) => location.pathname !== `/dashboard/events/${event}/check-in`,
    )
    if (events.length === 0) return
    if (everything)
      return say({ message: `${waits} We send them when somebody who runs events logs in here.` })
    let saved = 0
    let lost = 0
    let refusal = ''
    for (const event of events) {
      const answer = await sendAll(event)
      saved += answer.saved
      lost += answer.lost
      refusal ||= answer.refusal ?? ''
    }
    if (saved > 0) say({ message: `${amount(saved, 'check-in')} from this phone saved` })
    if (lost > 0) {
      say({ message: `${amount(lost, 'check-in')} not saved: no seat at that event any more` })
    }
    if (refusal === 'not_allowed') {
      say({ message: `${waits} We send them when somebody who runs events logs in here.` })
    } else if (refusal) say({ message: `${waits} We try again when you open the dashboard again.` })
  })
  useEffect(() => {
    // Without a store there is nothing to forget.
    clean().catch(() => {})
  }, [everything])
  return null
}
