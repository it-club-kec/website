import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { showBlocks } from '@/lib/blocks-shown'
import { life, tags } from '@/lib/cache'
import { must } from '@/lib/db/must'
import { publicDb } from '@/lib/db/public'
import { isSlug } from '@/lib/slug'
import { socialSites } from './setting-words'
import type { HomeStrip, LinkButton, Notice, SitePage } from './site'

const toButton = (label: string | null, href: string | null): LinkButton | null =>
  label && href ? { label, href } : null

export async function publishedPages() {
  'use cache'
  cacheLife(life.edits)
  cacheTag(tags.pages())
  const rows = must(
    await publicDb
      .from('pages')
      .select('slug, title, in_menu, words_changed_at')
      .order('title')
      .limit(100),
  )
  return rows.map(({ slug, title, in_menu, words_changed_at }) => ({
    slug,
    title,
    inMenu: in_menu,
    changedAt: words_changed_at,
  }))
}

export async function pageBySlug(slug: string): Promise<SitePage | null> {
  'use cache'
  if (!isSlug(slug)) return null
  cacheLife(life.edits)
  cacheTag(tags.page(slug), tags.media())
  const row = must(
    await publicDb
      .from('pages')
      .select('slug, title, theme, blocks')
      .eq('slug', slug)
      .maybeSingle(),
  )
  return row && { ...row, blocks: await showBlocks(row.blocks) }
}

/** The database gives only the notices of this moment, so ask it again every minute. */
export async function currentNotices(): Promise<Notice[]> {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.notices())
  const rows = must(
    await publicDb
      .from('notices')
      .select('id, title, message, button_label, link, starts_at, ends_at')
      .order('starts_at', { ascending: false })
      .limit(10),
  )
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    message: row.message,
    button: toButton(row.button_label, row.link),
    startsAt: row.starts_at,
    endsAt: row.ends_at,
  }))
}

/**
 * Null when the club wants no words there. The database gives the row of a message only in its time,
 * so ask it again every minute. The dates are checked here too, for a database without that rule yet.
 */
export async function homeStrip(): Promise<HomeStrip | null> {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.homeStrip())
  const [base, now] = await Promise.all([
    publicDb.from('home_strip_base').select('shown, empty_text').single(),
    publicDb
      .from('home_strip')
      .select('label, message, button_label, link, starts_at, ends_at')
      .maybeSingle(),
  ])
  const { shown, empty_text: emptyText } = must(base)
  const row = must(now)
  if (!shown) return null
  const isOn =
    (!row?.starts_at || Date.parse(row.starts_at) <= Date.now()) &&
    (!row?.ends_at || Date.parse(row.ends_at) > Date.now())
  return {
    message:
      row?.message && isOn
        ? {
            label: row.label,
            text: row.message,
            button: toButton(row.button_label, row.link),
            startsAt: row.starts_at,
            endsAt: row.ends_at,
          }
        : null,
    emptyText,
  }
}

/** The database opens joining by itself at the chosen time, so ask it again every minute. */
export async function siteSettings() {
  'use cache'
  cacheLife(life.clock)
  cacheTag(tags.site())
  const row = must(
    await publicDb
      .from('site_settings')
      .select(
        'discord_url, joining_open, joining_opens_at, joining_closed_text, registration_on, flags_on, certificates_on, forms_on, place, social_name, answer_time',
      )
      .single(),
  )
  return {
    discordUrl: row.discord_url,
    joiningOpen: row.joining_open,
    joiningOpensAt: row.joining_opens_at,
    joiningClosedText: row.joining_closed_text,
    registrationOn: row.registration_on,
    flagsOn: row.flags_on,
    certificatesOn: row.certificates_on,
    formsOn: row.forms_on,
    place: row.place,
    socialName: row.social_name,
    answerTime: row.answer_time,
  }
}

/** It stands on every page. A life by the clock would make each of them again every minute. */
export async function footerLinks() {
  'use cache'
  cacheLife(life.edits)
  cacheTag(tags.site())
  const [row, written] = await Promise.all([
    publicDb
      .from('site_settings')
      .select('discord_url, instagram_url, facebook_url, github_url, linkedin_url, youtube_url')
      .single()
      .then(must),
    publishedPages(),
  ])
  const address: Record<keyof typeof socialSites, string | null> = {
    discord: row.discord_url,
    instagram: row.instagram_url,
    facebook: row.facebook_url,
    github: row.github_url,
    linkedin: row.linkedin_url,
    youtube: row.youtube_url,
  }
  return {
    social: Object.entries(socialSites).flatMap(([name, look]) => {
      const href = address[name as keyof typeof socialSites]
      return href ? [{ ...look, href }] : []
    }),
    written: written
      .filter(({ slug, inMenu }) => inMenu && slug !== 'privacy')
      .map(({ slug, title }) => ({ label: title, href: `/${slug}` })),
  }
}

export async function redirects() {
  'use cache'
  cacheLife(life.edits)
  cacheTag(tags.redirects())
  const rows = must(
    await publicDb.from('redirects').select('from_path, to_path').order('from_path').limit(1000),
  )
  return rows.map(({ from_path, to_path }) => ({ from: from_path, to: to_path }))
}
