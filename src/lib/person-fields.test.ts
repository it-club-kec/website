import { describe, expect, it } from 'vitest'
import { emailField, longTextField, nameField, nepaliMobileField } from './person-fields'

const name = (typed: string) => nameField.safeParse(typed)

describe('name', () => {
  it('accepts names as people write them', () => {
    // The last ones need the unseen joiners to be written correctly.
    const names = [
      'Asha',
      'R.K. Sharma',
      'S.Thapa',
      "D'Souza-Rai",
      'आशा राई',
      'Li 李',
      'श्\u200dरेष्ठ',
      'क्\u200cष',
    ]
    for (const typed of names) {
      expect(name(typed).data).toBe(typed)
    }
  })

  it('makes one clean line of it', () => {
    expect(name('  Asha\r\nBcc: \t Rai\u0000 ').data).toBe('Asha Bcc: Rai')
    expect(name('Asha\u202eiaR').data).toBe('AshaiaR')
    expect(name('A\u200bs\u00adh\u2060a\ufeff\u{e0041}').data).toBe('Asha')
  })

  it('refuses a name that carries a link or a tag, so nobody can send adverts with it', () => {
    const plain = ['Win at evil.com', 'https://a.b', 'www.evil', '<b>Asha</b>', 'a@b.co']
    const disguised = [
      'ｅｖｉｌ．ｃｏｍ',
      'evil\uff0ecom',
      'evil\u3002com',
      'evil.\u200dcom',
      'ev\u200cil\u2024com',
      'evil\ufe0e.com',
    ]
    for (const typed of [...plain, ...disguised]) {
      expect(name(typed).error?.issues[0]?.message).toMatch(/only your name/)
    }
  })

  it('refuses a name that nobody can see', () => {
    for (const typed of [
      '\u200d\u200c',
      '\u3164',
      '\u115f\u1160',
      '\u2800',
      '\u200b',
      '\u0301',
      '...',
    ]) {
      expect(name(typed).error?.issues[0]?.message).toBe('Write your name.')
    }
  })

  it('refuses nothing, only spaces, and too much', () => {
    expect(name('').error?.issues[0]?.message).toBe('Write your name.')
    expect(name(' \n\u0000').error?.issues[0]?.message).toBe('Write your name.')
    expect(name('a'.repeat(81)).success).toBe(false)
    expect(name('a'.repeat(100_000)).success).toBe(false)
  })
})

describe('email', () => {
  it('gives every way to write one address the same form', () => {
    expect(emailField.parse('  Asha.Rai@Example.COM ')).toBe('asha.rai@example.com')
  })

  it('refuses two addresses, line breaks and half an address', () => {
    for (const typed of ['a@b.co,c@d.co', 'a@b.co\nBcc: c@d.co', 'a@b', '<a@b.co>', '']) {
      expect(emailField.safeParse(typed).success).toBe(false)
    }
  })
})

it('keeps the lines of a message and drops what cannot be seen', () => {
  expect(longTextField(50).parse(' One\r\nTwo\u0007\u202e \n\nThree ')).toBe('One\nTwo\n\nThree')
  expect(longTextField(5).safeParse('123456').success).toBe(false)
})

describe('mobile number of Nepal', () => {
  const read = (typed: string) => {
    const { data, error } = nepaliMobileField.safeParse(typed)
    return data ?? error?.issues[0]?.message
  }

  it('takes every way people write one and keeps ten digits', () => {
    for (const typed of [
      '9812345678',
      ' 981-234 5678 ',
      '+977 9812345678',
      '+977-981-2345678',
      '009779812345678',
      '9779812345678',
      '९८१२३४५६७८',
    ]) {
      expect(read(typed)).toBe('9812345678')
    }
    for (const start of ['970', '971', '974', '976', '980', '984', '986', '988']) {
      expect(read(`${start}1234567`)).toBe(`${start}1234567`)
    }
  })

  it('says what is wrong with all others', () => {
    const digits = 'A mobile number has 10 digits, like 98XXXXXXXX.'
    const start = 'A mobile number of Nepal starts with 97 or 98.'
    expect(read('')).toBe('Write your mobile number.')
    expect(read('981234567')).toBe(digits)
    expect(read('98123456789')).toBe(digits)
    expect(read('014412345')).toBe(digits)
    expect(read('9612345678')).toBe(start)
    expect(read('9912345678')).toBe(start)
    expect(read('1234567890')).toBe(start)
    expect(read('+919812345678')).toBe('Use a mobile number of Nepal, with digits only.')
    expect(read('98123abc78')).toBe('Use a mobile number of Nepal, with digits only.')
  })
})
