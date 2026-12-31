import { describe, expect, it } from 'vitest'
import { checkNames, guessColumns, readFile, readTable } from './names'

const bytes = (text: string) => new TextEncoder().encode(text)
const people = (text: string, there: { name: string; email: string | null }[] = []) => {
  const table = readTable(text)
  return checkNames(table, guessColumns(table), there)
}

describe('a list from a file or the clipboard', () => {
  it.each([
    ['commas', 'Name,Email\nAsha,asha@example.com'],
    ['semicolons, as Excel writes them in some countries', 'Name;Email\nAsha;asha@example.com'],
    ['tabs, from a copied sheet', 'Name\tEmail\nAsha\tasha@example.com'],
    ['a line that names the sign', 'sep=;\r\nName;Email\r\nAsha;asha@example.com\r\n'],
    ['the hidden first sign of Excel', '\uFEFFName,Email\r\nAsha,asha@example.com\r\n'],
    ['old line ends', 'Name,Email\rAsha,asha@example.com'],
  ])('reads %s', (_, text) => {
    expect(readTable(text)).toEqual([
      ['Name', 'Email'],
      ['Asha', 'asha@example.com'],
    ])
  })

  it('reads quotes, commas, line breaks and quotes inside a cell', () => {
    expect(
      readTable('Name,Note\n"Example, Asha","says ""hi""\nand more"\nBibek "BB" Test,x'),
    ).toEqual([
      ['Name', 'Note'],
      ['Example, Asha', 'says "hi"\nand more'],
      ['Bibek "BB" Test', 'x'],
    ])
  })

  it('loses nobody when a quote is never closed', () => {
    expect(readTable('Name,Email\n"Asha,asha@example.com\nBibek,b@example.com')).toHaveLength(3)
  })

  it('leaves out empty lines and fills short ones', () => {
    expect(readTable('A,B,C\n\n,,\n1\n')).toEqual([
      ['A', 'B', 'C'],
      ['1', '', ''],
    ])
  })

  it('keeps Nepali names whole', () => {
    expect(readTable('नाम,इमेल\nश्रीकृष्ण ज्ञवाली,k@example.com')[1]?.[0]).toBe('श्रीकृष्ण ज्ञवाली')
  })
})

describe('the file itself', () => {
  it('reads UTF-8 and the UTF-16 that Excel calls "Unicode text"', () => {
    expect(readFile(bytes('Name\nनाम'))).toEqual({ text: 'Name\nनाम' })
    const wide = new Uint8Array([
      0xff,
      0xfe,
      ...new Uint8Array(new Uint16Array([0x928, 0x93e, 0x92e]).buffer),
    ])
    expect(readFile(wide)).toEqual({ text: 'नाम' })
  })

  it('reads old Western files instead of showing question marks', () => {
    expect(readFile(new Uint8Array([0x5a, 0x6f, 0xeb]))).toEqual({ text: 'Zoë' })
  })

  it.each([
    ['a new Excel file', [0x50, 0x4b, 3, 4]],
    ['an old Excel file', [0xd0, 0xcf, 0x11, 0xe0]],
  ])('says how to save %s as CSV', (_, start) => {
    expect(readFile(new Uint8Array(start))).toEqual({ problem: expect.stringContaining('CSV') })
  })

  it('refuses something that is not text', () => {
    expect(readFile(new Uint8Array([1, 0, 0, 2, 0, 9]))).toHaveProperty('problem')
  })
})

describe('which column is which', () => {
  const guess = (text: string) => guessColumns(readTable(text))
  it.each([
    ['by heading', 'No,Full Name,Phone,Email Address\n1,Asha,98,a@example.com', [1], 3],
    ['by a Nepali heading', 'क्र.सं.,नाम,इमेल\n1,आशा,a@example.com', [1], 2],
    ['first and last name', 'First name,Last name,E-mail\nAsha,Example,a@example.com', [0, 1], 2],
    [
      'the answers of a Google Form',
      'Timestamp,Email Address,Your name,College\n2/14/2027 10:00:00,a@example.com,Asha Example,KEC',
      [2],
      1,
    ],
    [
      'a name, not the name of the college',
      'College name,Student name,mail\nKEC,Asha,a@example.com',
      [1],
      2,
    ],
    ['without emails', 'Name\nAsha', [0], null],
  ])('%s', (_, text, name, email) => {
    expect(guess(text)).toEqual({ hasHeading: true, name, email })
  })

  it('looks at the content when there is no heading', () => {
    expect(guess('1,a@example.com,Asha Example\n2,b@example.com,Bibek Test')).toEqual({
      hasHeading: false,
      name: [2],
      email: 1,
    })
    expect(guess('Asha Example\nBibek Test')).toEqual({ hasHeading: false, name: [0], email: null })
  })
})

describe('what needs a look', () => {
  it('tidies spaces and capitals of addresses', () => {
    expect(people('Name,Email\n  Asha   Example , ASHA@Example.com ').people).toEqual([
      { line: 2, name: 'Asha Example', email: 'asha@example.com' },
    ])
  })

  it('joins first and last name', () => {
    expect(people('First name,Last name,Email\nAsha,Example,a@example.com').people[0]?.name).toBe(
      'Asha Example',
    )
  })

  it('names each problem in the line where it is', () => {
    const { people: found } = people(
      'Name,Email\n,a@example.com\nAsha,asha.example.com\nBibek,\nwww.advert.com,x@example.com',
    )
    expect(
      found.map(({ line, nameProblem, emailProblem }) => [line, nameProblem, emailProblem]),
    ).toEqual([
      [2, 'The name is missing.', undefined],
      [3, undefined, 'This is not a whole email address.'],
      [4, undefined, undefined],
      [5, 'This looks like a link and not like a name.', undefined],
    ])
    expect(found[2]?.email).toBe('')
  })

  it('keeps a double once and says so', () => {
    const { people: found, doubles } = people(
      'Name,Email\nAsha,a@example.com\nasha,A@example.com\nBibek,\nBibek,',
    )
    expect(found.map(({ name }) => name)).toEqual(['Asha', 'Bibek', 'Bibek'])
    expect(doubles).toBe(1)
  })

  it('asks when two names share one address', () => {
    const { people: found } = people('Name,Email\nAsha,a@example.com\nBibek,a@example.com')
    expect(found.map(({ note }) => note)).toEqual([undefined, 'Asha has the same email.'])
    expect(found[1]?.emailProblem).toBeUndefined()
  })

  it('points at a name that is there twice without an email', () => {
    const { people: found } = people('Name,Email\nAsha,\nasha,\nBibek,')
    expect(found.map(({ note }) => note?.slice(0, 23))).toEqual([
      undefined,
      'This name is here twice',
      undefined,
    ])
    const [again] = people('Name,Email\nAsha,', [{ name: 'Asha', email: null }]).people
    expect(again?.note).toMatch(/^This name is here twice/)
  })

  it('leaves out who is in the group already', () => {
    const found = people('Name,Email\nAsha,a@example.com\nBibek,b@example.com', [
      { name: 'ASHA', email: 'a@example.com' },
    ])
    expect(found.people.map(({ name }) => name)).toEqual(['Bibek'])
    expect(found.already).toBe(1)
  })

  it('reads 1000 people quickly', () => {
    const lines = Array.from({ length: 1000 }, (_, at) => `Person ${at},p${at}@example.com`)
    const start = performance.now()
    expect(people(`Name,Email\n${lines.join('\n')}`).people).toHaveLength(1000)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})
