'use server'

import { refresh } from 'next/cache'
import { staffAction } from '@/lib/action'
import { adminOnly } from '@/lib/auth/staff'
import { clearCache, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import type { Database } from '@/lib/db/types'
import { aiForSchema, settingsSchema, switchSchema } from './setting-schema'
import { settingsToEdit } from './setting-staff'
import { switches } from './setting-words'

export const saveSettings = staffAction({
  name: 'settings.save',
  right: 'pages',
  input: settingsSchema,
  run: async ({ values, db }) => {
    const answer = await db
      .from('site_settings')
      .update({
        version: values.version,
        discord_url: values.discord,
        instagram_url: values.instagram,
        facebook_url: values.facebook,
        github_url: values.github,
        linkedin_url: values.linkedin,
        youtube_url: values.youtube,
        place: values.place,
        social_name: values.socialName,
        answer_time: values.answerTime,
      })
      .eq('id', 1)
    const saved = answer.error?.message !== 'stale_version'
    if (saved) {
      must(answer)
      clearCache(tags.site())
      refresh()
    }
    const now = await settingsToEdit(db)
    return { saved, version: now.version, current: now.words }
  },
})

/** It does not ask for the version: in an emergency a switch has to work at once. */
export const setSwitch = staffAction({
  name: 'settings.switch',
  roles: adminOnly,
  input: switchSchema,
  run: async ({ values: { name, on }, db }) => {
    const change: Database['public']['Tables']['site_settings']['Update'] = {
      [switches[name].column]: on,
    }
    must(await db.from('site_settings').update(change).eq('id', 1))
    clearCache(tags.site())
    refresh()
    return { on }
  },
})

/** Who may use AI tools. The database disconnects whoever is left out. */
export const setAiFor = staffAction({
  name: 'settings.ai',
  roles: ['super_admin'],
  input: aiForSchema,
  run: async ({ values: { who }, db }) => {
    must(await db.from('site_settings').update({ ai_for: who }).eq('id', 1))
    clearCache(tags.site())
    refresh()
  },
})
