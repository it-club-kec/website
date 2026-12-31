import { z } from 'zod'

const tidy = (text: string) => {
  try {
    const { hostname, pathname } = new URL(text.replace(/^(https?:\/\/)?/i, 'https://'))
    return { host: hostname.replace(/^www\./, ''), parts: pathname.split('/').filter(Boolean) }
  } catch {
    return { host: '', parts: [] }
  }
}

/** Takes what people copy, with or without `https://` and with the extras after `?`. Empty is null. */
const link = (read: (text: string) => string | undefined, wrong: string) =>
  z
    .string()
    .trim()
    .max(300, 'This address is too long.')
    .transform((text, context) => {
      if (!text) return null
      const found = read(text)
      if (!found) context.addIssue({ code: 'custom', message: wrong })
      return found ?? null
    })

export const githubLink = link((text) => {
  const { host, parts } = tidy(
    /^@?[\w-]+$/.test(text) ? `github.com/${text.slice(+(text[0] === '@'))}` : text,
  )
  const [name = ''] = parts
  return host === 'github.com' && /^[A-Za-z0-9-]+$/.test(name)
    ? `https://github.com/${name}`
    : undefined
}, 'Write the address of the profile, like github.com/name.')

export const linkedinLink = link((text) => {
  const { host, parts } = tidy(text)
  return /^([a-z]{2,3}\.)?linkedin\.com$/.test(host) && parts[0] === 'in' && parts[1]
    ? `https://www.linkedin.com/in/${parts[1]}`
    : undefined
}, 'Write the address of the profile, like linkedin.com/in/name.')

/** For a page of the club. What follows `?` is left out, because people copy trackers with it. */
const clubPage = (site: string, wrong: string, start = `www.${site}`) =>
  link((text) => {
    const { host, parts } = tidy(text)
    const path = parts.join('/')
    return host.replace(/^m\./, '') === site && /^[\w@.%/-]+$/.test(path)
      ? `https://${start}/${path}`
      : undefined
  }, wrong)

export const clubLinks = {
  instagram: clubPage('instagram.com', 'Write it like instagram.com/name.'),
  facebook: clubPage('facebook.com', 'Write it like facebook.com/name.'),
  github: clubPage('github.com', 'Write it like github.com/name.', 'github.com'),
  linkedin: clubPage('linkedin.com', 'Write it like linkedin.com/company/name.'),
  youtube: clubPage('youtube.com', 'Write it like youtube.com/@name.'),
}

/** The site needs this one: many buttons lead there. */
export const discordInvite = z
  .string()
  .trim()
  .max(300, 'This address is too long.')
  .transform((text, context) => {
    const { host, parts } = tidy(text)
    const code = host === 'discord.gg' ? parts[0] : host === 'discord.com' ? parts[1] : ''
    if (code && /^[\w-]+$/.test(code)) return `https://discord.gg/${code}`
    context.addIssue({ code: 'custom', message: 'Write the invite link, like discord.gg/name.' })
    return z.NEVER
  })
