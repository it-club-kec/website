import { holdQueue } from './registrations'
import { sql } from './sql'

/** For the files that send emails: this run holds the queue, and the day starts without any email. */
export default async function setup() {
  const letGo = await holdQueue()
  sql(
    `update private.email_quota set used = 0, bulk = 0 where day = (now() at time zone 'UTC')::date`,
  )
  return letGo
}
