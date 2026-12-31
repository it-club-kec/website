import { expect, test } from 'vitest'
import { clubLinks, discordInvite, githubLink, linkedinLink } from './profile-links'

test.each([
  ['', null],
  ['made-up', 'https://github.com/made-up'],
  ['@made-up', 'https://github.com/made-up'],
  ['github.com/made-up', 'https://github.com/made-up'],
  [' http://www.github.com/made-up/some-repo?tab=stars ', 'https://github.com/made-up'],
])('reads the GitHub address %j', (typed, saved) => {
  expect(githubLink.parse(typed)).toBe(saved)
})

test.each([
  ['', null],
  ['linkedin.com/in/made-up', 'https://www.linkedin.com/in/made-up'],
  [
    'https://np.linkedin.com/in/made-up-1a2b/?originalSubdomain=np',
    'https://www.linkedin.com/in/made-up-1a2b',
  ],
])('reads the LinkedIn address %j', (typed, saved) => {
  expect(linkedinLink.parse(typed)).toBe(saved)
})

test.each([
  'javascript:alert(1)',
  'https://github.com',
  'https://github.com.evil.example/made-up',
  'https://evil.example/github.com/made-up',
  'two words',
])('refuses %j', (typed) => {
  expect(githubLink.safeParse(typed).success).toBe(false)
  expect(linkedinLink.safeParse(typed).success).toBe(false)
})

test('refuses a LinkedIn page that is not a person', () => {
  expect(linkedinLink.safeParse('https://linkedin.com/company/made-up').success).toBe(false)
})

test.each([
  ['instagram', 'instagram.com/made.up/?igsh=abc', 'https://www.instagram.com/made.up'],
  ['facebook', 'https://m.facebook.com/made.up', 'https://www.facebook.com/made.up'],
  ['github', 'https://www.github.com/made-up', 'https://github.com/made-up'],
  ['linkedin', 'linkedin.com/company/made-up/', 'https://www.linkedin.com/company/made-up'],
  ['youtube', 'https://youtube.com/@made-up', 'https://www.youtube.com/@made-up'],
  ['youtube', ' ', null],
] as const)('reads a page of the club on %s: %j', (site, typed, saved) => {
  expect(clubLinks[site].parse(typed)).toBe(saved)
})

test('a page of the club stays on its own site', () => {
  for (const link of Object.values(clubLinks)) {
    for (const typed of ['javascript:alert(1)', 'https://evil.example/made-up', 'two words']) {
      expect(link.safeParse(typed).success, typed).toBe(false)
    }
  }
})

test('the Discord link is an invite', () => {
  expect(discordInvite.parse('discord.gg/abc?event=1')).toBe('https://discord.gg/abc')
  expect(discordInvite.parse('https://discord.com/invite/abc')).toBe('https://discord.gg/abc')
  for (const typed of ['', 'https://discord.com', 'https://evil.example/abc']) {
    expect(discordInvite.safeParse(typed).success, typed).toBe(false)
  }
})
