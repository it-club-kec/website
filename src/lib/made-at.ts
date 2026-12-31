import 'server-only'
import { cacheLife, io } from 'next/cache'
import { life } from './cache'

/** When this page was made. `useNow` starts from it, so the browser first draws the same as the HTML. */
export async function madeAt() {
  'use cache'
  cacheLife(life.clock)
  return Date.now()
}

/** This moment, for pages that are made for each visit. */
export async function rightNow() {
  await io()
  return Date.now()
}
