// Writes every email with made-up people into a folder, and a page that shows them side by side.
//   node scripts/preview-emails.mjs /tmp/emails && open /tmp/emails/index.html
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const folder = process.argv[2] && resolve(process.argv[2])
if (!folder || !relative(root, folder).startsWith('..')) {
  console.error('Give a folder outside this repository: node scripts/preview-emails.mjs <folder>')
  process.exit(1)
}

// Node runs TypeScript by itself, but it does not know "@/", missing endings and JSON.
registerHooks({
  resolve(name, context, next) {
    const local = name.startsWith('@/')
      ? new URL(`../src/${name.slice(2)}`, import.meta.url).href
      : name.startsWith('.')
        ? new URL(name, context.parentURL).href
        : null
    return next(
      local && existsSync(new URL(`${local}.ts`)) ? `${local}.ts` : (local ?? name),
      context,
    )
  },
  load(url, context, next) {
    if (!url.endsWith('.json')) return next(url, context)
    const source = `export default ${readFileSync(new URL(url), 'utf8')}`
    return { format: 'module', source, shortCircuit: true }
  },
})

process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000'
const site = process.env.NEXT_PUBLIC_SITE_URL
const email = await import('../src/lib/email/templates.ts')

const { groupEmail } = await import('../src/lib/email/letter.ts')

const when = {
  place: 'Computer lab',
  startsAt: '2027-02-14T04:15:00Z',
  endsAt: '2027-02-14T07:15:00Z',
}
const calendar = {
  google: 'https://calendar.google.com/calendar/render?action=TEMPLATE',
  outlook: 'https://outlook.office.com/calendar/0/deeplink/compose',
  file: `${site}/events/build-your-first-website/calendar.ics`,
}
const visit = {
  ...when,
  name: 'Asha Example',
  title: 'Build your first website',
  eventLink: `${site}/events/build-your-first-website`,
  cancelLink: `${site}/cancel-seat#example`,
  ticketLink: `${site}/ticket#example`,
  calendar,
  cover: 'website-color',
}
const dristi = {
  place: 'Main hall',
  startsAt: '2027-01-24T04:15:00Z',
  endsAt: '2027-01-25T04:15:00Z',
  title: 'Dristi 4.0',
}
const answer = {
  name: 'Asha Example',
  reply: '',
  discordLink: 'https://discord.gg/example',
  eventsLink: `${site}/events`,
  from: 'Sita',
}
const link = `${site}/login/confirm#example`
const contactLink = `${site}/contact`
const text = { name: 'Asha Example', title: 'Git without fear', link }
const { stopLink } = groupEmail
const remind = (now) => email.reminder({ ...visit, now: Date.parse(now) })
const photo = (key) => ({ src: `${site}/email/covers/${key}.png`, alt: 'People at the event' })

const emails = {
  'seat-saved': email.seatSaved(visit),
  'seat-saved-short': email.seatSaved({
    ...visit,
    ticketLink: undefined,
    calendar: undefined,
    cover: undefined,
  }),
  'waiting-list': email.onWaitingList(visit),
  'seat-free': email.seatFree(visit),
  'reminder-3-days': remind('2027-02-11T04:15:00Z'),
  'reminder-tomorrow': remind('2027-02-13T04:15:00Z'),
  'reminder-today': remind('2027-02-14T01:15:00Z'),
  'reminder-without-day': email.reminder(visit),
  'event-changed': email.eventChanged({
    ...visit,
    startsAt: '2027-02-15T04:15:00Z',
    endsAt: '2027-02-15T07:15:00Z',
    before: when,
    waiting: false,
    from: 'Sita',
  }),
  'event-changed-waiting': email.eventChanged({ ...visit, waiting: true }),
  'event-cancelled': email.eventCancelled({
    ...visit,
    reason: 'The lab gets new computers that week, and we want you to use them.',
    eventsLink: `${site}/events`,
    from: 'Sita',
  }),
  'event-letter': email.eventLetter({
    name: visit.name,
    title: visit.title,
    subject: 'What to bring on Sunday',
    body: 'Please bring your laptop and its charger. Everything else is ready.',
    links: { event: visit.eventLink, cancel: visit.cancelLink },
    when,
    cover: 'website-black',
    from: 'Sita',
    stopLink,
  }),
  'how-was-it': email.howWasIt({
    ...text,
    title: visit.title,
    feedbackLink: `${site}/feedback#example`,
    photosLink: `${site}/gallery/build-your-first-website`,
    photos: [photo('website-color'), photo('live-coding-black'), photo('meet-up-color')],
  }),
  'event-invitation': email.eventInvitation({
    ...visit,
    name: groupEmail.name,
    words:
      'In three hours you go from an empty page to a website of your own. Beginners are welcome.',
    stopLink,
  }),
  'hackathon-invitation': email.hackathonInvitation({
    ...dristi,
    name: 'Asha Example',
    words: 'One night. One build. Bring a team, an idea and your laptops, and see how far you get.',
    teams: '3 or 4 people',
    eventLink: `${site}/dristi`,
    stopLink,
  }),
  'team-registered': email.teamRegistered({
    ...dristi,
    name: 'Asha Example',
    team: 'Null Pointers',
    dristiLink: `${site}/dristi`,
    calendar,
  }),
  'news-again': email.newsAgain({ yesLink: `${site}/news/yes#example` }),
  'joining-open': email.joiningOpen({
    joinLink: `${site}/join`,
    leaveLink: `${site}/join/leave#example`,
  }),
  'join-accepted': email.joinAccepted({ ...answer, from: undefined }),
  'join-declined': email.joinDeclined(answer),
  'message-reply': email.messageReply({
    reply: 'Hi Asha,\nYes, first years can join the CTF.\n\nBring your own laptop.',
    message: 'Can first years join the CTF? And do I need a team?',
    from: 'Sita',
    contactLink,
  }),
  'certificate-ready': email.certificateReady({
    name: 'Asha Example',
    kind: 'Certificate of participation',
    event: 'Build your first website, 14 February 2027',
    number: 'WEB-7K4P-9M',
    link: `${site}/certificates/WEB-7K4P-9M`,
  }),
  'article-live': email.articleLive(text),
  'draft-to-review': email.draftToReview({
    ...text,
    name: 'Sita Example',
    writer: 'Asha Example',
    role: 'Community writer',
  }),
  'draft-notes': email.draftNotes({
    ...text,
    from: 'Sita Example',
    message: 'Lovely read. Fix one word and it is ready.\nI look again tomorrow.',
    notes: [
      {
        kind: 'Great part',
        passage: 'Git is hard for everybody at first.',
        text: 'Lovely start. Keep it exactly like this.',
      },
      {
        kind: 'Fix this',
        passage: 'Then just rebase it.',
        text: 'A beginner does not know this word yet. Add one small example.',
      },
    ],
  }),
  'draft-notes-only-words': email.draftNotes({
    ...text,
    from: 'Sita Example',
    message: 'Please make it shorter. Half as long is enough.',
    notes: [],
  }),
  invite: email.invite({ link, from: 'Sita', role: 'Club writer', email: 'asha@example.com' }),
  'invite-short': email.invite({ link }),
  'access-given': email.accessGiven({
    name: 'Asha Example',
    role: 'Community writer',
    can: 'Write articles and guides, and send them for review',
    loginLink: `${site}/login`,
  }),
  'access-declined': email.accessDeclined({ name: 'Asha Example', contactLink }),
  'confirm-address': email.confirmAddress({ link }),
  'reset-password': email.resetPassword({ link }),
  'confirm-its-you': email.confirmItsYou({ code: '481516' }),
  'security-notice': email.securityNotice({
    what: 'The password of your account was changed.',
    contactLink,
  }),
  'change-address-new': email.changeAddress({ link, isNew: true, needsBoth: true }),
  'change-address-current': email.changeAddress({ link, isNew: false, needsBoth: true }),
  'long-words': email.seatSaved({
    ...visit,
    name: '<b>Bad</b>\r\nBcc: x@example.com',
    title: 'A very long title about computers '.repeat(4) + 'x'.repeat(90),
    place: 'The big room behind the library on the second floor',
  }),
}

mkdirSync(folder, { recursive: true })
cpSync(join(root, 'public/email'), join(folder, 'email'), { recursive: true })
// The pictures come from the folder, so the page needs no server. Every theme gets its own file.
const dark = '@media (prefers-color-scheme:dark)'
const show = (html, theme) =>
  html
    .replaceAll(`${site}/email/`, 'email/')
    .replace(dark, `@media ${theme === 'dark' ? 'all' : 'not all'}`)
const rows = Object.entries(emails).map(([name, { subject, html, text }]) => {
  writeFileSync(join(folder, `${name}.html`), html)
  writeFileSync(join(folder, `${name}.txt`), `Subject: ${subject}\n\n${text}`)
  for (const theme of ['light', 'dark']) {
    writeFileSync(join(folder, `${name}.${theme}.html`), show(html, theme))
  }
  const preview = /mso-hide:all">(.*?)&#847;/.exec(html)?.[1]
  const size = Math.round(Buffer.byteLength(html) / 1000)
  const frame = (theme, width) =>
    `<iframe src="${name}.${theme}.html" title="${name}, ${theme}, ${width}" width="${width}" height="1100"></iframe>`
  return `<section id="${name}"><h2>${subject.replaceAll('<', '&lt;')}</h2><p>${preview} <small>${name}, ${size} KB, <a href="${name}.txt">text</a></small></p>
${frame('light', 640)}${frame('dark', 640)}${frame('light', 390)}${frame('dark', 390)}${frame('light', 320)}</section>`
})
writeFileSync(
  join(folder, 'index.html'),
  `<!doctype html><html lang="en"><meta charset="utf-8"><title>Every email</title>
<style>body{font:16px/1.5 system-ui;margin:32px;width:2500px}iframe{border:1px solid #ccc;margin-right:16px}h2{margin:48px 0 0}</style>
<h1>Every email</h1>${rows.join('\n')}</html>`,
)
process.stdout.write(`${rows.length} emails are in ${folder}, start with index.html\n`)
