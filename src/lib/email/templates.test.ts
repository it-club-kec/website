import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { coverKeys } from '@/components/art/cover-keys'
import { dark, light, quietInk } from './colors'
import { emailIcons, iconLooks } from './icons'
import type { EmailContent } from './letter'
import { compose, fit, groupEmail } from './letter'
import * as templates from './templates'
import { usualAnswers } from './usual-answers'

const site = 'http://localhost:3100'

/** Fills every template with the same words, so one test covers all of them. */
function every(words: string): Record<keyof typeof templates, EmailContent> {
  const when = {
    place: words,
    startsAt: '2027-02-14T04:15:00Z',
    endsAt: '2027-02-14T07:15:00Z',
  }
  const calendar = {
    google: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=a',
    outlook: 'https://outlook.office.com/calendar/0/deeplink/compose?subject=a',
    file: `${site}/events/web/calendar.ics`,
  }
  const visit = {
    ...when,
    name: words,
    title: words,
    eventLink: `${site}/events/web`,
    cancelLink: `${site}/cancel-seat#id=1&version=1&code=a`,
    ticketLink: `${site}/ticket#id=1&version=1&code=a`,
    calendar,
    cover: 'website-color',
  }
  const news = {
    ...when,
    title: words,
    words,
    eventLink: visit.eventLink,
    stopLink: groupEmail.stopLink,
  }
  const answer = {
    name: words,
    reply: words,
    discordLink: 'https://discord.gg/x',
    eventsLink: `${site}/events`,
    from: words,
  }
  const link = `${site}/login/confirm#type=signup&token=a`
  const contactLink = `${site}/contact`
  const text = { name: words, title: words, link }
  return {
    seatSaved: templates.seatSaved(visit),
    onWaitingList: templates.onWaitingList(visit),
    seatFree: templates.seatFree(visit),
    eventChanged: templates.eventChanged({
      ...visit,
      waiting: true,
      before: { ...when, place: `${words} 2` },
      from: words,
    }),
    eventCancelled: templates.eventCancelled({
      ...visit,
      reason: words,
      eventsLink: `${site}/events`,
    }),
    reminder: templates.reminder(visit),
    eventLetter: templates.eventLetter({
      name: words,
      title: words,
      subject: `News: ${words}`,
      body: words,
      links: { event: visit.eventLink, cancel: visit.cancelLink },
      when,
      stopLink: groupEmail.stopLink,
    }),
    howWasIt: templates.howWasIt({
      name: words,
      title: words,
      feedbackLink: `${site}/events/web/feedback`,
      photosLink: `${site}/gallery/web`,
      photos: [{ src: 'https://res.cloudinary.com/x/a.jpg', alt: words }],
    }),
    eventInvitation: templates.eventInvitation({ ...news, name: words, cover: 'website-color' }),
    hackathonInvitation: templates.hackathonInvitation({ ...news, teams: words }),
    teamRegistered: templates.teamRegistered({
      ...visit,
      team: words,
      dristiLink: `${site}/dristi`,
    }),
    newsAgain: templates.newsAgain({ yesLink: `${site}/news/yes#id=1&version=1&code=a` }),
    joiningOpen: templates.joiningOpen({ joinLink: `${site}/join`, leaveLink: link }),
    joinAccepted: templates.joinAccepted(answer),
    joinDeclined: templates.joinDeclined(answer),
    messageReply: templates.messageReply({
      reply: words,
      message: words,
      from: words,
      contactLink,
    }),
    certificateReady: templates.certificateReady({
      name: words,
      kind: words,
      event: words,
      number: 'WEB-7K4P-9M',
      link,
    }),
    articleLive: templates.articleLive(text),
    draftToReview: templates.draftToReview({ ...text, writer: words, role: words }),
    draftNotes: templates.draftNotes({
      ...text,
      from: words,
      message: words,
      notes: Array.from({ length: 9 }, () => ({ kind: 'Fix this', passage: words, text: words })),
    }),
    confirmAddress: templates.confirmAddress({ link }),
    resetPassword: templates.resetPassword({ link }),
    invite: templates.invite({ link, from: words, role: words, email: words }),
    accessGiven: templates.accessGiven({ name: words, role: words, loginLink: link, can: words }),
    accessDeclined: templates.accessDeclined({ name: words, contactLink }),
    confirmItsYou: templates.confirmItsYou({ code: words }),
    securityNotice: templates.securityNotice({ what: words, contactLink }),
    changeAddress: templates.changeAddress({ link, isNew: true, needsBoth: true }),
  }
}
const preview = ({ html }: EmailContent) =>
  /mso-hide:all">(.*?)&#847;/.exec(html)?.[1]?.replaceAll('&#39;', "'") ?? ''

const attack = `"><img src=x onerror=alert(1)><a href='https://evil.example'>&amp;\r\nBcc: all@example.com\u2028\u202e`

describe.each(Object.entries(every(attack)))('%s with an attack in every word', (_, email) => {
  it('has no tag of the attacker', () => {
    expect(email.html).not.toMatch(/<img src=x|onerror=alert\(1\)>|<a href='https:\/\/evil/)
    expect(email.html.match(/<!doctype html>/g)).toHaveLength(1)
  })

  it('has a subject of one short line', () => {
    expect(email.subject).toMatch(/^[^\p{Cc}\u2028\u202e]{5,150}$/u)
  })
})

describe.each(Object.entries(every('Asha Rai')))('%s', (_, email) => {
  const { subject, html, text } = email

  it('loads only pictures, from us or from a safe address, and has no tracking', () => {
    expect(html).not.toMatch(/<script|<link|<iframe|<form|url\(|@import/i)
    for (const [, src = ''] of html.matchAll(/src="([^"]+)"/g)) {
      if (src.startsWith('https://res.cloudinary.com/')) continue
      expect(src.startsWith(`${site}/email/`)).toBe(true)
      expect(existsSync(`public${new URL(src).pathname}`)).toBe(true)
    }
    for (const [image] of html.matchAll(/<img[^>]*>/g))
      expect(image).toMatch(/ width="\d+".* alt="/)
  })

  it('says nothing with an icon alone, and gives every button one', () => {
    for (const [icon] of html.matchAll(/<img[^>]*\/email\/icons\/[^>]*>/g))
      expect(icon).toContain('alt=""')
    for (const [, inside = ''] of html.matchAll(/<a [^>]*>(.*?)<\/a>/gs))
      expect(inside.replace(/<[^>]*>/g, '').trim()).not.toBe('')
    for (const [, inside = ''] of html.matchAll(/<a class="on-button"[^>]*>(.*?)<\/a>/gs))
      expect(inside).toContain('-tile.png')
  })

  it('has a language, a heading, dark colors and a layout that readers skip', () => {
    expect(html).toContain('<html lang="en">')
    expect(html.match(/<h1/g)).toHaveLength(1)
    expect(html).toContain('prefers-color-scheme:dark')
    expect(html).toContain('role="presentation"')
  })

  it('says the same in plain text, with every link', () => {
    const links = [...html.matchAll(/href="([^"]+)"/g)].map(([, href = '']) =>
      href.replaceAll('&amp;', '&'),
    )
    for (const link of links) expect(text).toContain(link)
    expect(text).not.toMatch(/<\w|&amp;|undefined/)
    expect(html).not.toContain('undefined')
  })

  it('has a short subject, and a preview that adds something', () => {
    expect([...subject].length).toBeLessThan(45)
    expect(preview(email).length).toBeGreaterThan(10)
    expect(preview(email).length).toBeLessThan(90)
    expect(preview(email)).not.toContain(subject)
  })

  it('stays small enough that Gmail shows all of it', () => {
    expect(Buffer.byteLength(html)).toBeLessThan(90_000)
  })

  it('has no word that shouts, pushes or sounds like a machine', () => {
    const words = `${subject} ${preview(email)} ${text}`.replace(/https?:\S+/g, '')
    expect(words.match(/!/g) ?? []).toHaveLength(0)
    expect(words).not.toMatch(
      /—|\b(dear|valued|urgent|hurry|act now|last chance|click here|free)\b/i,
    )
    expect(words.replace('RESEND_UNSUBSCRIBE_URL', '')).not.toMatch(/\b[A-Z]{4,}\b/)
  })
})

describe('event emails', () => {
  const visit = {
    name: 'Asha Example',
    title: 'Web basics',
    place: 'Computer lab',
    startsAt: '2027-02-14T04:15:00Z',
    endsAt: '2027-02-14T07:15:00Z',
    eventLink: `${site}/events/web`,
    cancelLink: `${site}/cancel-seat#id=1`,
  }

  it('show the time in Nepal', () => {
    expect(templates.seatSaved(visit).text).toContain('14 February, Sunday\n10:00 to 13:00')
    expect(templates.reminder(visit).subject).toBe('Reminder: Web basics, 14 February, 10:00')
  })

  it('never say "tomorrow" without knowing when they go out', () => {
    const { html, text } = templates.reminder(visit)
    expect(html + text).not.toMatch(/tomorrow|today/i)
  })

  it.each([
    ['2027-02-11T04:15:00Z', 'In 3 days: Web basics', '3 days to go.'],
    // Already the 13th in Nepal, and still the 12th in London.
    ['2027-02-12T19:00:00Z', 'Tomorrow, 10:00: Web basics', 'See you tomorrow.'],
    ['2027-02-13T18:30:00Z', 'Today, 10:00: Web basics', 'It’s today.'],
  ])('count the days in Nepal at %s', (now, subject, title) => {
    const email = templates.reminder({ ...visit, now: Date.parse(now) })
    expect(email.subject).toBe(subject)
    expect(email.text.startsWith(title)).toBe(true)
  })

  it('name what is new, and only that', () => {
    const { startsAt, endsAt, place } = visit
    const later = { startsAt: '2027-02-15T04:15:00Z', endsAt: '2027-02-15T07:15:00Z' }
    const change = (now: object, before?: typeof visit) =>
      templates.eventChanged({ ...visit, ...now, before, waiting: false }).subject
    expect(change(later, visit)).toBe('New time: Web basics')
    expect(change({ place: 'Main hall' }, visit)).toBe('New place: Web basics')
    expect(change({ ...later, place: 'Main hall' }, visit)).toBe('New time and place: Web basics')
    expect(change(later)).toBe('Changed: Web basics')
    const written = [startsAt, endsAt].map((at) => at.replace('Z', '+00:00'))
    expect(change({ startsAt: written[0], endsAt: written[1], place: `${place} ` }, visit)).toBe(
      'New plan: Web basics',
    )
  })

  it('show the code for the door only when there is one', () => {
    expect(templates.seatSaved(visit).text).toContain('just say your name')
    const ticketLink = `${site}/ticket#id=1`
    expect(templates.seatSaved({ ...visit, ticketLink }).text).toContain(
      `Show my QR code:\n${ticketLink}`,
    )
  })

  it('leave out a drawing that does not exist', () => {
    const { html } = templates.seatSaved({ ...visit, cover: '../../x' })
    expect(html).not.toContain('covers/')
  })
})

it.each([
  ['Asha Example', 'Hi Asha,'],
  ['Dr. Asha Example', 'Hi Dr. Asha Example,'],
  ['K Example', 'Hi K Example,'],
  [groupEmail.name, `Hi ${groupEmail.name},`],
])('says hello to %s', (name, hello) => {
  const { text } = templates.accessDeclined({ name, contactLink: `${site}/contact` })
  expect(text).toContain(hello)
})

it('cuts between words', () => {
  expect(fit('Build your first website', 40)).toBe('Build your first website')
  expect(fit('Build your first website', 14)).toBe('Build your…')
  expect([...fit('x'.repeat(90), 20)]).toHaveLength(20)
})

it('has a picture for every icon, and the gray ones can be seen on light and on dark', () => {
  for (const name of emailIcons)
    for (const look of iconLooks)
      expect(existsSync(`public/email/icons/${name}-${look}.png`)).toBe(true)
  for (const { card, canvas } of [light, dark])
    for (const ground of [card, canvas]) expect(contrast(quietInk, ground)).toBeGreaterThan(3)
})

it('has a picture for every cover', () => {
  for (const key of coverKeys) expect(existsSync(`public/email/covers/${key}.png`)).toBe(true)
})

/** WCAG 2, relative luminance. */
function contrast(one: string, two: string) {
  const [high = 0, low = 0] = [one, two]
    .map((color) => {
      const [red = 0, green = 0, blue = 0] = [1, 3, 5].map((at) => {
        const part = Number.parseInt(color.slice(at, at + 2), 16) / 255
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue
    })
    .sort((a, b) => b - a)
  return (high + 0.05) / (low + 0.05)
}

it.each([
  ['light', light],
  ['dark', dark],
])('is easy to read in %s', (_, color) => {
  const pairs = [
    [color.text, color.card],
    [color.text, color.canvas],
    [color.muted, color.card],
    [color.muted, color.canvas],
    [color.text, color.line],
    [color.onBrand, color.brand],
    [color.onButton, color.button],
  ] as const
  for (const [ink, ground] of pairs) expect(contrast(ink, ground)).toBeGreaterThan(4.5)
  expect(contrast(color.edge, color.card)).toBeGreaterThan(3)
})

it('uses the words of staff instead of ours', () => {
  const answer = { name: 'Asha', discordLink: 'https://discord.gg/x', eventsLink: `${site}/events` }
  expect(templates.joinDeclined({ ...answer, reply: '' }).text).toContain('Hi Asha,')
  const { declined } = usualAnswers
  expect(templates.joinDeclined({ ...answer, reply: declined }).text).toContain('Hi Asha,')
  const own = templates.joinDeclined({ ...answer, reply: 'Hello,\nnext year.' })
  expect(own.text).toContain('Hello,\nnext year.')
  expect(own.html).toContain('Hello,<br>next year.')
  expect(own.text).not.toContain('Hi Asha,')
})

it('refuses a button that is not a safe address', () => {
  const button = (href: string) => () =>
    compose({
      subject: 's',
      preview: 'p',
      title: 't',
      parts: [{ button: 'Go', href, icon: 'mail' }],
      why: 'w',
    })
  expect(button('javascript:alert(1)')).toThrow('unsafe_link')
  expect(button('http://evil.example')).toThrow('unsafe_link')
  expect(button(`${groupEmail.stopLink}x`)).toThrow()
  expect(button('https://discord.gg/x')).not.toThrow()
  expect(button(groupEmail.stopLink)).not.toThrow()
})

it('shows the few words of the reviewer above the notes, and only when there are some', () => {
  const draft = { name: 'Asha', title: 'Learn Git', link: `${site}/dashboard`, from: 'Sita Rai' }
  const notes = [{ kind: 'Fix this' as const, passage: 'Seven teams', text: 'It was eleven.' }]
  const both = templates.draftNotes({ ...draft, notes, message: 'Lovely read.\n<b>One</b> word.' })
  expect(both.text.indexOf('Sita wrote:\nLovely read.')).toBeGreaterThan(0)
  expect(both.text.indexOf('Lovely read.')).toBeLessThan(both.text.indexOf('Seven teams'))
  expect(both.html).toContain('Lovely read.<br>&lt;b&gt;One&lt;/b&gt; word.')
  expect(templates.draftNotes({ ...draft, notes, message: ' ' }).text).not.toContain('Sita wrote')
  const alone = templates.draftNotes({ ...draft, notes: [], message: 'Make it shorter.' })
  expect(alone.text).toContain('Make it shorter.')
  expect(alone.text).not.toMatch(/\bnotes?\b/)
})
