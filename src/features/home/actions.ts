'use server'

import { z } from 'zod'
import { pictureId } from '@/features/media/schema'
import { staffAction } from '@/lib/action'
import { ActionProblem } from '@/lib/action-result'
import { clearCache, refresh, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'

export const saveClubLife = staffAction({
  name: 'home.club_life',
  right: ['pages', 'events'],
  input: z.strictObject({ place1: pictureId, place2: pictureId, place3: pictureId }),
  run: async ({ values: { place1, place2, place3 }, db }) => {
    const answer = await db.rpc('home_photos_set', {
      p_media: [place1 ?? 0, place2 ?? 0, place3 ?? 0],
    })
    if (answer.error?.message === 'not_public') {
      throw new ActionProblem(
        'refused',
        'One of these photos was deleted, or its album is not published. Choose another one.',
      )
    }
    must(answer)
    clearCache(tags.clubLife())
    refresh()
  },
})
