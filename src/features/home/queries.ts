import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { life, tags } from '@/lib/cache'
import { fillPlaces } from './club-life'
import { readClubLife } from './read-club-life'

export async function clubLife() {
  'use cache'
  cacheLife(life.faces)
  cacheTag(tags.clubLife(), tags.albums(), tags.media())
  const { chosen, latest } = await readClubLife()
  return fillPlaces(chosen, latest)
}
