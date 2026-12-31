import { type CoverKey, coverKeys } from '@/components/art/cover-keys'
import { manyLines, oneLine } from '@/lib/plain-text'
import { siteUrl } from '@/lib/public-env'
import { dark, light, type Palette, paper } from './colors'
import type { EmailIcon, iconLooks } from './icons'

export type Calendar = { google: string; outlook: string; file: string }
export type Note = { kind: 'Fix this' | 'Idea' | 'Great part'; passage: string; text: string }
type Facts = [label: string, value: string][]

export type Part =
  | string
  | { quiet: string; icon?: EmailIcon }
  | { facts: Facts }
  | { button: string; href: string; icon: EmailIcon }
  | { link: string; href: string; icon: EmailIcon }
  | {
      ticket: {
        /** The day, or the hour when it is today. */
        big: string
        beside: [strong: string, small: string]
        time: string
        title: string
        facts: Facts
        cover?: string
        isWaiting?: boolean
      }
    }
  | { calendar: Calendar; title: string }
  | { change: { before?: string; now: string; isCalm?: boolean } }
  | { steps: [title: string, text: string][] }
  | { quote: string; label: string }
  | { notes: Note[] }
  | { code: string }
  | { certificate: { kind: string; name: string; event: string; number: string } }
  | { signed: string }
  | { yak: string }
  /** For emails with a link into an account. */
  | { safety: true }

export type Picture = { src: string; alt: string }
type Look =
  | { look?: 'club' | 'dashboard' | 'dristi' }
  | { look: 'moment'; yak: 'hello' | 'proud' | 'happy'; line: string }

export type Letter = {
  subject: string
  /** What an inbox shows after the subject. */
  preview: string
  title: string
  /** Stands beside the title, so people see at once what the email is about. */
  icon?: EmailIcon
  parts: Part[]
  why: string
  /** Says the edition of Dristi. */
  sender?: string
  cover?: string
  photos?: Picture[]
  /** For news only. It takes the person off the list. */
  stopLink?: string
} & Look
export type EmailContent = { subject: string; html: string; text: string }

/** Resend fills these in, for each person, when one email goes to a whole group. */
export const groupEmail = {
  name: '{{{contact.first_name|there}}}',
  stopLink: '{{{RESEND_UNSUBSCRIBE_URL}}}',
}

const entities: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
}
/** Every word in an email passes through here, also our own. */
const escape = (text: string) => text.replace(/[&<>"']/g, (sign) => entities[sign] ?? '')
const lines = (text: string) => manyLines(text).split('\n').map(escape).join('<br>')

/** The name is what an operator sees in the queue, where the words of an error never go. */
class UnsafeLink extends Error {
  override name = 'UnsafeLink'
}

function address(href: string) {
  if (href === groupEmail.stopLink) return href
  const { protocol, origin } = new URL(href)
  if (protocol !== 'https:' && origin !== new URL(siteUrl).origin)
    throw new UnsafeLink('unsafe_link')
  return href
}

/** Cuts between words. Inboxes cut in the middle of one. */
export function fit(text: string, most: number) {
  const line = oneLine(text)
  const letters = [...line]
  if (letters.length <= most) return line
  const cut = letters.slice(0, most - 1).join('')
  return `${cut.replace(/\s+\S*$/u, '').replace(/[,.:;]$/, '')}…`
}

const sans = `-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif`
const fonts = `font-family:'DM Sans',${sans}`
const headings = `font-family:'Chakra Petch',${sans}`
const body = `${fonts};font-size:16px;line-height:24px`
const small = `${fonts};font-size:14px;line-height:20px`
const wrap = 'overflow-wrap:anywhere;word-break:break-word'
const table = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'

const picture = (name: string) => escape(new URL(`/email/${name}.png`, siteUrl).href)
/** Only decoration: the words beside it say the same, also when an inbox hides pictures. */
const icon = (name: EmailIcon, look: (typeof iconLooks)[number], size = 20, style = '') =>
  `<img src="${picture(`icons/${name}-${look}`)}" width="${size}" height="${size}" alt="" style="vertical-align:middle;${style}">`
/** What a line of facts is about. A label without an icon stays only a word. */
const factIcons: Record<string, EmailIcon> = {
  Date: 'calendar-month',
  Time: 'schedule',
  Until: 'schedule',
  Place: 'location-on',
  Event: 'event',
  Teams: 'group',
  Team: 'group',
  'Seat for': 'person',
  'In line': 'person',
  Title: 'article',
  Writer: 'person',
  'Your role': 'contacts',
  'Your login': 'mail',
  'You can': 'check',
  What: 'info',
}
const coverPicture = (key?: string) =>
  coverKeys.includes(key as CoverKey) ? picture(`covers/${key}`) : undefined

const darkRules: [name: string, rule: string][] = [
  ['canvas', `background:${dark.canvas}`],
  ['card', `background:${dark.card}`],
  ['line', `border-color:${dark.line}`],
  ['edge', `border-color:${dark.edge}`],
  ['frame', `border-color:${dark.text}`],
  ['text', `color:${dark.text}`],
  ['muted', `color:${dark.muted}`],
  ['button', `background:${dark.button}`],
  ['on-button', `color:${dark.onButton}`],
  ['badge', `background:${dark.line};color:${dark.text}`],
  // These look the same in both themes. Without a rule some programs turn them around.
  ['volt', `background:${dark.brand}`],
  ['ink', `color:${dark.onBrand}`],
  ['paper', `background:${paper}`],
]
const rules = (before: string) =>
  darkRules.map(
    ([name, rule]) => `${before}.${name}{${rule.replaceAll(';', '!important;')}!important}`,
  )
// Outlook on phones and the web adds "data-ogsc" and "data-ogsb" in dark mode instead of the media query.
const styles = `:root{color-scheme:light dark;supported-color-schemes:light dark}
img{border:0}
@media (max-width:599px){.btn{width:100%!important}.btn a{display:block!important;padding-right:12px!important}.wide{display:none!important}}
@media (min-width:600px){.pad{padding-left:40px!important;padding-right:40px!important}.word{font-size:72px!important;line-height:76px!important}.day{font-size:88px!important;line-height:80px!important}.h1{font-size:36px!important;line-height:42px!important}.yak{width:216px!important}}
@media (prefers-color-scheme:dark){${rules('').join('')}}
${rules('[data-ogsc] ').join('')}${rules('[data-ogsb] ').join('')}`

const factRow = (color: Palette, [label, value]: [string, string]) => {
  const line = `border-top:1px solid ${color.line};padding:12px 0;text-align:left;vertical-align:top`
  const name = factIcons[label]
  return `<tr>
<th scope="row" class="muted line" width="112" style="${line};padding-right:12px;${small};line-height:24px;font-weight:400;color:${color.muted}">${name ? icon(name, 'quiet', 20, 'margin:-2px 8px 0 0') : ''}${escape(oneLine(label))}</th>
<td class="text line" style="${line};${body};font-weight:600;color:${color.text};${wrap}">${escape(oneLine(value))}</td>
</tr>`
}

const outlined = (color: Palette, label: string, href: string, name: EmailIcon) =>
  `<a class="text edge" href="${escape(address(href))}" style="display:inline-block;margin:0 8px 8px 0;padding:13px 15px 13px 12px;border:1px solid ${color.edge};${headings};font-size:16px;line-height:20px;font-weight:600;color:${color.text};text-decoration:none">${icon(name, 'quiet', 20, 'margin:-2px 8px 0 0')}${escape(label)}</a>`

function ticketHtml(color: Palette, ticket: Extract<Part, { ticket: unknown }>['ticket']) {
  const { big, beside, time, title, facts, cover, isWaiting } = ticket
  const drawing = isWaiting ? undefined : coverPicture(cover)
  const ink = isWaiting ? color.text : color.onBrand
  const letters = isWaiting ? 'text' : 'ink'
  const background = isWaiting ? '' : ` class="volt" bgcolor="${color.brand}"`
  const fill = isWaiting ? '' : `background:${color.brand};`
  const frame = isWaiting ? `;border:2px dashed ${color.text}` : ''
  const cell = (words: string, style: string, name?: EmailIcon, size = 20) =>
    `<p class="${letters}" style="margin:0;color:${ink};${style};${wrap}">${name ? icon(name, isWaiting ? 'quiet' : 'ink', size, 'margin:-3px 8px 0 0') : ''}${escape(oneLine(words))}</p>`
  const cut = isWaiting
    ? ''
    : `<table ${table} width="100%"><tr><td width="24" height="24" style="width:24px;height:24px;font-size:0;line-height:0"><img src="${picture('cut')}" width="24" height="24" alt="" style="display:block"></td><td${background} style="${fill}font-size:0;line-height:0">&nbsp;</td></tr></table>`
  return `<table ${table} width="100%" ${isWaiting ? 'class="frame"' : ''} style="border-collapse:separate${frame}"><tr><td${background} style="${fill}padding:24px 24px ${isWaiting ? 24 : 4}px">
<table ${table} width="100%"><tr>
<td style="vertical-align:middle"><table ${table}><tr>
<td style="padding-right:12px;vertical-align:middle"><p class="${letters} day" style="margin:0;color:${ink};${headings};font-size:68px;line-height:64px;font-weight:700;letter-spacing:-2px;white-space:nowrap">${escape(big)}</p></td>
<td style="vertical-align:middle">${cell(beside[0], `${headings};font-size:24px;line-height:28px;font-weight:600`)}${cell(beside[1], body)}</td>
</tr></table></td>
${drawing ? `<td class="wide" width="176" align="right" style="vertical-align:top"><img src="${drawing}" width="176" height="92" alt="" style="display:block"></td>` : ''}
</tr></table>
<div style="height:12px;line-height:12px;font-size:0">&nbsp;</div>
${cell(time, `${headings};font-size:24px;line-height:30px;font-weight:600`, 'schedule', 24)}
<table ${table} width="100%" style="margin:16px 0"><tr><td ${isWaiting ? 'class="frame" ' : ''}style="border-top:2px dashed ${ink};font-size:0;line-height:0">&nbsp;</td></tr></table>
${cell(title, `${headings};font-size:20px;line-height:26px;font-weight:600`)}
<table ${table} width="100%" style="margin-top:12px"><tr>${facts
    .map(
      ([label, value]) =>
        `<td width="${Math.round(100 / facts.length)}%" style="padding-right:12px;vertical-align:top">${cell(label, small, factIcons[label], 16)}${cell(value, `${body};font-weight:600`)}</td>`,
    )
    .join('')}</tr></table>
</td></tr></table>${cut}`
}

function changeHtml(
  color: Palette,
  { before, now, isCalm }: Extract<Part, { change: unknown }>['change'],
) {
  const old = before
    ? `<tr><td class="canvas" bgcolor="${color.canvas}" style="padding:16px 24px;background:${color.canvas}">
<p class="muted" style="margin:0 0 4px;${small};color:${color.muted}">${icon('close', 'quiet', 16, 'margin:-3px 6px 0 0')}Before</p>
<p class="muted" style="margin:0;${body};color:${color.muted};text-decoration:line-through;${wrap}">${lines(before)}</p></td></tr>`
    : ''
  const [name, letters, background, ink] = isCalm
    ? ['canvas', 'text', color.canvas, color.text]
    : ['volt', 'ink', color.brand, color.onBrand]
  return `<table ${table} width="100%">${old}
<tr><td class="${name}" bgcolor="${background}" style="padding:16px 24px 20px;background:${background}">
<p class="${letters}" style="margin:0 0 4px;${small};color:${ink}">${icon(isCalm ? 'info' : 'calendar-month', isCalm ? 'quiet' : 'ink', 16, 'margin:-3px 6px 0 0')}Now</p>
<p class="${letters}" style="margin:0;${headings};font-size:20px;line-height:26px;font-weight:600;color:${ink};${wrap}">${lines(now)}</p></td></tr></table>`
}

const noteIcons = {
  'Great part': 'favorite',
  'Fix this': 'edit',
  Idea: 'lightbulb',
} as const

function noteHtml(color: Palette, { kind, passage, text }: Note) {
  const [name, background, ink] =
    kind === 'Great part'
      ? ['volt ink', color.brand, color.onBrand]
      : ['badge', color.line, color.text]
  return `<table ${table} width="100%" style="margin:0 0 12px"><tr><td class="canvas frame" bgcolor="${color.canvas}" style="padding:16px 20px;background:${color.canvas};border-left:4px solid ${color.text}">
<p style="margin:0 0 8px;${small}"><span class="${name}" style="display:inline-block;padding:2px 8px;background:${background};font-weight:600;color:${ink}">${icon(noteIcons[kind], kind === 'Great part' ? 'ink' : 'quiet', 16, 'margin:-3px 6px 0 0')}${escape(kind)}</span></p>
${passage ? `<p class="muted" style="margin:0 0 4px;${body};color:${color.muted};${wrap}">“${escape(oneLine(passage))}”</p>` : ''}
<p class="text" style="margin:0;${body};color:${color.text};${wrap}">${lines(text)}</p></td></tr></table>`
}

const safetyText = `The button opens ${new URL(siteUrl).host} and nothing else. We never ask for your password in an email.`

function partHtml(color: Palette, part: Part): string {
  const beside = (name: EmailIcon, words: string, size = 20) =>
    `<table ${table}><tr><td width="${size}" style="padding:2px 10px 0 0;vertical-align:top">${icon(name, 'quiet', size, 'display:block')}</td><td>${words}</td></tr></table>`
  const text = (words: string, name: 'text' | 'muted' = 'text') =>
    `<p class="${name}" style="margin:0;${body};color:${color[name]};${wrap}">${words}</p>`
  if (typeof part === 'string') return text(lines(part))
  if ('quiet' in part) {
    const words = text(lines(part.quiet), 'muted')
    return part.icon ? beside(part.icon, words) : words
  }
  if ('ticket' in part) return ticketHtml(color, part.ticket)
  if ('change' in part) return changeHtml(color, part.change)
  if ('notes' in part) return part.notes.map((note) => noteHtml(color, note)).join('')
  if ('facts' in part) {
    const rows = part.facts.map((fact) => factRow(color, fact)).join('')
    return `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse">${rows}</table>`
  }
  if ('calendar' in part) {
    const { google, outlook, file } = part.calendar
    return `<p class="text" style="margin:0 0 12px;${body};font-weight:600;color:${color.text}">${escape(part.title)}</p>
<div style="margin-bottom:-8px">${outlined(color, 'Google Calendar', google, 'calendar-month')}${outlined(color, 'Outlook', outlook, 'event')}${outlined(color, 'Apple and others', file, 'download')}</div>`
  }
  if ('steps' in part) {
    const rows = part.steps.map(
      ([title, words], index) => `<tr>
<td width="28" style="padding:0 12px 16px 0;vertical-align:top"><p class="volt ink" style="margin:0;width:28px;background:${color.brand};${headings};font-size:16px;line-height:28px;font-weight:600;text-align:center;color:${color.onBrand}">${index + 1}</p></td>
<td style="padding:2px 0 16px;vertical-align:top"><p class="text" style="margin:0;${body};font-weight:600;color:${color.text}">${escape(title)}</p>${text(escape(words), 'muted')}</td>
</tr>`,
    )
    return `<table ${table} width="100%" style="margin-bottom:-16px">${rows.join('')}</table>`
  }
  if ('quote' in part) {
    return `<table ${table} width="100%"><tr><td class="line" style="padding:4px 0 4px 20px;border-left:4px solid ${color.line}">
<p class="muted" style="margin:0 0 4px;${small};color:${color.muted}">${icon('chat', 'quiet', 16, 'margin:-3px 6px 0 0')}${escape(part.label)}</p>${text(lines(part.quote), 'muted')}</td></tr></table>`
  }
  if ('code' in part) {
    return `<table ${table} width="100%"><tr><td class="canvas" bgcolor="${color.canvas}" style="padding:20px 24px;background:${color.canvas}">
<p class="muted" style="margin:0 0 4px;${small};color:${color.muted}">Your code</p>
<p class="text" style="margin:0;${headings};font-size:40px;line-height:46px;font-weight:700;letter-spacing:4px;color:${color.text};${wrap}">${escape(oneLine(part.code))}</p></td></tr></table>`
  }
  if ('certificate' in part) {
    const { kind, name, event, number } = part.certificate
    const line = (words: string, style: string) =>
      `<p class="ink" style="margin:0 0 6px;color:${light.text};${style};${wrap}">${escape(oneLine(words))}</p>`
    return `<table ${table} width="100%"><tr><td class="paper" align="center" bgcolor="${paper}" style="padding:28px 20px 22px;background:${paper};border:2px solid ${light.text};text-align:center">
<img src="${picture('mark')}" width="40" height="40" alt="" style="display:inline-block;margin-bottom:12px">
${line(kind, small)}${line(name, `${headings};font-size:30px;line-height:36px;font-weight:700`)}${line(event, `${body};font-weight:600`)}${line(number, `font-family:'JetBrains Mono',Menlo,Consolas,monospace;font-size:14px;line-height:20px`)}</td></tr></table>`
  }
  if ('signed' in part) {
    return `${part.signed ? `<p class="text" style="margin:0;${body};font-weight:600;color:${color.text}">${escape(oneLine(part.signed))}</p>` : ''}${text('KEC IT Club', 'muted')}`
  }
  if ('yak' in part) {
    return `<table ${table}><tr><td width="48" style="padding-right:12px;vertical-align:middle"><img src="${picture('yak')}" width="48" height="48" alt="" style="display:block"></td>
<td style="vertical-align:middle">${text(escape(part.yak), 'muted')}</td></tr></table>`
  }
  if ('safety' in part) {
    return `<table ${table} width="100%"><tr><td class="line" style="padding:14px 16px;border:1px solid ${color.line}">${beside('security', `<p class="muted" style="margin:0;${small};color:${color.muted}">${escape(safetyText)}</p>`, 24)}</td></tr></table>`
  }
  const href = escape(address(part.href))
  if ('link' in part) {
    return `<p style="margin:0;${body}">${icon(part.icon, 'quiet', 20, 'margin:-2px 10px 0 0')}<a class="text" href="${href}" style="color:${color.text};text-decoration:underline">${escape(part.link)}</a></p>`
  }
  return `<table class="btn" ${table}><tr>
<td class="button" bgcolor="${color.button}" style="background:${color.button}"><a class="on-button" href="${href}" style="display:inline-block;padding-right:24px;${headings};font-size:16px;line-height:48px;font-weight:600;color:${color.onButton};text-decoration:none">${icon(part.icon, 'tile', 48, 'margin-right:12px;vertical-align:top')}${escape(part.button)}</a></td>
</tr></table>`
}

const factLines = (facts: Facts) =>
  facts.map(([label, value]) => `${oneLine(label)}: ${oneLine(value)}`).join('\n')

function partText(part: Part): string {
  if (typeof part === 'string') return manyLines(part)
  if ('quiet' in part) return manyLines(part.quiet)
  if ('facts' in part) return factLines(part.facts)
  if ('ticket' in part) {
    const { big, beside, time, title, facts } = part.ticket
    return `${oneLine(title)}\n${big} ${beside[0]}, ${beside[1]}\n${time}\n${factLines(facts)}`
  }
  if ('calendar' in part) {
    const { google, outlook, file } = part.calendar
    return `${part.title}:\nGoogle Calendar: ${address(google)}\nOutlook: ${address(outlook)}\nApple and others: ${address(file)}`
  }
  if ('change' in part) {
    const { before, now } = part.change
    return `${before ? `Before: ${oneLine(before.replaceAll('\n', ', '))}\n` : ''}Now: ${oneLine(now.replaceAll('\n', ', '))}`
  }
  if ('steps' in part) {
    return part.steps.map(([title, text], index) => `${index + 1}. ${title}. ${text}`).join('\n')
  }
  if ('quote' in part) return `${part.label}:\n${manyLines(part.quote)}`
  if ('notes' in part) {
    return part.notes
      .map(
        ({ kind, passage, text }) =>
          `${kind}:${passage ? ` “${oneLine(passage)}”` : ''}\n${manyLines(text)}`,
      )
      .join('\n\n')
  }
  if ('code' in part) return `Your code: ${oneLine(part.code)}`
  if ('certificate' in part) {
    const { kind, name, event, number } = part.certificate
    return [kind, name, event, number].map(oneLine).join('\n')
  }
  if ('signed' in part) return part.signed ? `${oneLine(part.signed)}\nKEC IT Club` : 'KEC IT Club'
  if ('yak' in part) return part.yak
  if ('safety' in part) return safetyText
  return `${'button' in part ? part.button : part.link}:\n${address(part.href)}`
}

const club = 'KEC IT Club, Kathmandu Engineering College, Kalimati, Kathmandu'
/** Add the pages of the club on other sites here, and every email shows them. */
const footerLinks: [name: string, href: string, icon: EmailIcon][] = [
  ['Website', new URL('/', siteUrl).href, 'language'],
  ['Events', new URL('/events', siteUrl).href, 'calendar-month'],
  ['Contact', new URL('/contact', siteUrl).href, 'mail'],
]
// Keeps an inbox from adding the first words of the email to a short preview.
const nothing = '&#847;&zwnj;&nbsp;'.repeat(90)

function top(color: Palette, letter: Letter, title: string) {
  const { look = 'club', sender = 'KEC IT Club' } = letter
  const onVolt = look === 'moment'
  const [name, background] = onVolt
    ? ['volt', color.brand]
    : look === 'dashboard'
      ? ['canvas', color.canvas]
      : ['card', color.card]
  const header = `<tr><td class="${name} pad" bgcolor="${background}" style="padding:24px 24px 20px;background:${background}"><table ${table} width="100%"><tr>
<td width="40" style="vertical-align:middle"><img src="${picture('mark')}" width="40" height="40" alt="" style="display:block"></td>
<td class="${onVolt ? 'ink' : 'text'}" style="padding-left:12px;vertical-align:middle;${headings};font-size:18px;line-height:24px;font-weight:600;color:${onVolt ? color.onBrand : color.text}">${escape(oneLine(sender))}</td>
${look === 'dashboard' ? `<td class="muted" align="right" style="vertical-align:middle;${small};color:${color.muted}">Dashboard</td>` : ''}
</tr></table></td></tr>`
  if (letter.look === 'moment') {
    return `${header}
<tr><td class="volt pad" bgcolor="${color.brand}" style="padding:12px 24px 0;background:${color.brand}">
<h1 class="ink word" style="margin:0;${headings};font-size:46px;line-height:50px;font-weight:700;letter-spacing:-1px;color:${color.onBrand};${wrap}">${escape(title)}</h1>
<table ${table} width="100%"><tr>
<td style="padding:0 12px 28px 0;vertical-align:bottom"><p class="ink" style="margin:0;${headings};font-size:20px;line-height:26px;font-weight:600;color:${color.onBrand};${wrap}">${escape(oneLine(letter.line))}</p></td>
<td class="yak" width="148" align="right" style="vertical-align:bottom"><img class="yak" src="${picture(`yak-${letter.yak}`)}" width="148" alt="The yak of the club" style="display:block;width:148px;height:auto;${small};color:${color.onBrand}"></td>
</tr></table></td></tr>`
  }
  const band = (src: string, alt: string, height: number) =>
    `<tr><td><img src="${src}" width="600" height="${height}" alt="${escape(alt)}" style="display:block;width:100%;height:auto;${small};color:${color.muted}"></td></tr>`
  const cover = coverPicture(letter.cover)
  const photos = letter.photos?.slice(0, 3)
  const row = photos?.length
    ? `<tr><td><table ${table} width="100%"><tr>${photos
        .map(
          ({ src, alt }) =>
            `<td width="${Math.round(100 / photos.length)}%" style="vertical-align:top"><img src="${escape(address(src))}" width="${600 / photos.length}" alt="${escape(oneLine(alt))}" style="display:block;width:100%;height:auto;${small};color:${color.muted}"></td>`,
        )
        .join('')}</tr></table></td></tr>`
    : ''
  return `${header}
${look === 'dristi' ? band(picture('dristi'), 'The eye of Dristi', 280) : cover ? band(cover, '', 315) : row}
<tr><td class="pad" style="padding:${look === 'club' && !cover && !row ? 12 : 32}px 24px 0">
<table ${table} width="100%"><tr><td style="vertical-align:middle"><h1 class="text h1" style="margin:0;${headings};font-size:30px;line-height:36px;font-weight:700;color:${color.text};${wrap}">${escape(title)}</h1></td>
${letter.icon ? `<td width="56" style="padding-left:16px;vertical-align:top">${icon(letter.icon, 'tile', 56, 'display:block')}</td>` : ''}</tr></table></td></tr>`
}

/** One letter, written once, gives the page and the plain text, so the two always say the same. */
export function compose(letter: Letter): EmailContent {
  const { parts, why, stopLink, look } = letter
  const color = look === 'dristi' ? dark : light
  const subject = [...oneLine(letter.subject)].slice(0, 150).join('')
  const title = oneLine(letter.title)
  const footer = (name: string, href: string, sign: EmailIcon) =>
    `<a class="text" href="${escape(address(href))}" style="display:inline-block;margin-right:16px;padding:4px 0;color:${color.text};font-weight:600;text-decoration:none">${icon(sign, 'quiet', 16, 'margin:-3px 6px 0 0')}<span style="text-decoration:underline">${escape(name)}</span></a>`
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escape(subject)}</title>
<style>${styles}</style>
<!--[if mso]><style>*{font-family:Arial,sans-serif!important}</style><![endif]-->
</head>
<body class="canvas" style="margin:0;padding:0;background:${color.canvas}">
<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escape(fit(letter.preview, 89))}${nothing}</div>
<table class="canvas" ${table} width="100%" bgcolor="${color.canvas}" style="background:${color.canvas}"><tr><td align="center">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
<table class="card" ${table} width="100%" bgcolor="${color.card}" style="max-width:600px;background:${color.card};text-align:left">
${top(color, letter, title)}
${parts.map((part) => `<tr><td class="pad" style="padding:24px 24px 0">${partHtml(color, part)}</td></tr>`).join('\n')}
<tr><td style="height:40px;font-size:0;line-height:0">&nbsp;</td></tr>
<tr><td class="canvas pad line" bgcolor="${color.canvas}" style="padding:28px 24px 32px;background:${color.canvas};border-top:1px solid ${color.line}">
<p style="margin:0 0 12px;${small}">${footerLinks.map((link) => footer(...link)).join('')}</p>
<p class="muted" style="margin:0 0 12px;${small};color:${color.muted};${wrap}">${escape(oneLine(why))}</p>
${stopLink ? `<p style="margin:0 0 12px;${small}">${footer('Stop these emails', stopLink, 'close')}</p>` : ''}
<p class="muted" style="margin:0;${small};color:${color.muted}">${club}</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body>
</html>`
  const text = [
    title,
    ...(letter.look === 'moment' ? [oneLine(letter.line)] : []),
    ...parts.map(partText),
    '--',
    why,
    ...(stopLink ? [`Stop these emails:\n${address(stopLink)}`] : []),
    footerLinks.map(([name, href]) => `${name}: ${href}`).join('\n'),
    club,
  ].join('\n\n')
  return { subject, html, text: `${text}\n` }
}
