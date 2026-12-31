import { expect, test } from 'vitest'
import { joinSchema } from '@/features/joining/schema'
import { contactId, isLinkCode, leaveContactsLink, oneClickLeaveLink } from '@/lib/links'
import { linkValues } from '@/lib/link-values'
import { interestWords } from './contact'
import { addSchema, importSchema, phoneField } from './schema'

const person = {
  name: 'Test Person',
  email: 'test@example.test',
  phone: '',
  college: '',
  class: '',
}

test('nobody is added without a yes', () => {
  const list = { from: 'a.csv', people: [person] }
  for (const agreed of [undefined, false, 'yes']) {
    expect(importSchema.safeParse({ ...list, agreed }).success).toBe(false)
    expect(addSchema.safeParse({ ...person, interests: [], agreed }).success).toBe(false)
  }
  expect(importSchema.safeParse({ ...list, agreed: true }).success).toBe(true)
})

test('a public form works without the box, and refuses what is not in it', () => {
  const join = {
    name: 'Test Person',
    email: 'a@example.test',
    phone: '9812345678',
    semester: '3',
    message: '',
    interests: [],
  }
  expect(joinSchema.safeParse(join).data?.news).toBeUndefined()
  expect(joinSchema.safeParse({ ...join, news: true, newsInterests: ['ctf'] }).success).toBe(true)
  expect(joinSchema.safeParse({ ...join, news: true, newsInterests: ['admin'] }).success).toBe(
    false,
  )
  expect(joinSchema.safeParse({ ...join, source: 'import' }).success).toBe(false)
})

test('a phone number is saved without its spaces and signs', () => {
  expect(phoneField.parse(' +977 (98) 000-00001 ')).toBe('+9779800000001')
  expect(phoneField.parse('')).toBe('')
  expect(phoneField.safeParse('=1+1').success).toBe(false)
  expect(phoneField.safeParse('123').success).toBe(false)
})

test('who said nothing gets everything', () => {
  expect(interestWords([])).toBe('Everything')
  expect(interestWords(['workshops', 'ctf'])).toBe('CTF, Workshops')
})

test('the links to leave hold no email, and their code is only for this list', () => {
  const id = contactId(' Test@Example.test')
  expect(id).toBe(contactId('test@example.test'))
  const [link, oneClick] = [leaveContactsLink(id), oneClickLeaveLink(id)]
  expect(link + oneClick).not.toMatch(/example\.test.*example|@/i)
  const { code } = linkValues(new URL(link).hash)
  expect(new URL(oneClick).searchParams.get('code')).toBe(code)
  expect(isLinkCode('leave-contacts', { id, version: 1 }, code)).toBe(true)
  expect(isLinkCode('leave-joining-list', { id, version: 1 }, code)).toBe(false)
})
