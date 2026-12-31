import 'server-only'
import { must } from '@/lib/db/must'
import type { SessionDb } from '@/lib/db/session'
import type { AiFor, SettingWords, SwitchName } from './setting-words'

export async function settingsToEdit(db: SessionDb) {
  const row = must(await db.from('site_settings').select('*').single())
  const words: SettingWords = {
    discord: row.discord_url,
    instagram: row.instagram_url ?? '',
    facebook: row.facebook_url ?? '',
    github: row.github_url ?? '',
    linkedin: row.linkedin_url ?? '',
    youtube: row.youtube_url ?? '',
    place: row.place,
    socialName: row.social_name,
    answerTime: row.answer_time,
  }
  const on: Record<SwitchName, boolean> = {
    registration: row.registration_on,
    forms: row.forms_on,
    flags: row.flags_on,
    certificates: row.certificates_on,
    email: row.email_on,
  }
  return {
    version: row.version,
    words,
    on,
    aiFor: row.ai_for as AiFor,
    joiningOpen: row.joining_open,
  }
}
