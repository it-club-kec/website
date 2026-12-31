import '../support/request'
import { afterAll, expect, test } from 'vitest'
import { eventBySlug } from '@/features/events/queries'
import { makeEvent, removeMine } from '../support/registrations'
import { sql } from '../support/sql'

afterAll(removeMine)

test('a Google Form promises seats only while someone counts its answers', async () => {
  const google = { registration: `'google'`, google_form_url: `'https://forms.gle/made-up'` }
  const { id, slug } = makeEvent({ seats: 40, set: google })
  const seats = async () => {
    const { seatLimit, seatsTaken } = (await eventBySlug(slug))?.registration ?? {}
    return [seatLimit, seatsTaken]
  }
  expect(await seats()).toEqual([null, 0])
  sql(`update public.event_seats set google_count = 12 where event_id = ${id}`)
  expect(await seats()).toEqual([40, 12])
})
