import { expect, test } from 'vitest'
import { readTable } from '@/features/certificates/names'
import { cut, guessAll, isWrong, phoneOf, readRows } from './rows'

const sheet = `Timestamp,Full name,Email address,Phone,Semester,College name
1/2/2027,Test Person,Test@Example.test,98-0000 0001,Semester 3,KEC
1/2/2027,Other Person,other@example.test,,5,Made up college
1/2/2027,Same Email,test@example.test,,1,KEC
1/2/2027,No Email,,9800000003,2,KEC`

test('finds the columns by their titles', () => {
  expect(guessAll(readTable(sheet))).toEqual({
    hasHeading: true,
    name: [1],
    email: 2,
    phone: 3,
    class: 4,
    college: 5,
  })
})

test('without titles it still finds the phone numbers by their look', () => {
  const table = readTable(
    'Test Person\ttest@example.test\t9800000001\nOther Person\to@example.test\t+9779800000002',
  )
  expect(guessAll(table)).toMatchObject({
    hasHeading: false,
    name: [0],
    email: 1,
    phone: 2,
    class: null,
  })
})

test('one row for each email, and a missing email stays to be corrected', () => {
  const table = readTable(sheet)
  const { rows, doubles } = readRows(table, guessAll(table))
  expect(doubles).toBe(1)
  expect(rows.map(({ email }) => email)).toEqual(['test@example.test', 'other@example.test', ''])
  expect(rows[0]).toEqual({
    line: 2,
    name: 'Test Person',
    email: 'test@example.test',
    phone: '9800000001',
    college: 'KEC',
    class: 'Semester 3',
  })
  expect(rows.map(isWrong)).toEqual([false, false, true])
})

test('a phone that is no number is left out, and it does not stop the person', () => {
  const table = readTable('Name,Email,Phone\nTest Person,test@example.test,ask my friend')
  const { rows } = readRows(table, { ...guessAll(table), phone: 2 })
  expect(rows[0]).toMatchObject({ phone: '' })
  expect(rows.map(isWrong)).toEqual([false])
})

test('of two numbers in one cell the first counts, and what cannot be read is counted', () => {
  for (const cell of [
    '9800000001 / 9800000002',
    '9800000001, 9800000002',
    '9800000001 9800000002',
    '9800000001.0',
    '98-0000 0001 or 9800000002',
  ]) {
    expect(phoneOf(cell), cell).toBe('9800000001')
  }
  const rows = ['9.8E+09', '12', 'none', '', '9800000004']
  const table = readTable(
    [
      'Name\tEmail\tPhone',
      ...rows.map((phone, i) => `Test Person\t${i}@example.test\t${phone}`),
    ].join('\n'),
  )
  const read = readRows(table, { ...guessAll(table), phone: 2 })
  expect(read.badPhones).toBe(2)
  expect(read.rows).toHaveLength(5)
})

test('a long text is cut between whole characters', () => {
  expect(cut(`${'a'.repeat(39)}😀`, 40)).toBe('a'.repeat(39))
  expect(cut('👩‍💻👩‍💻', 7)).toBe('👩‍💻')
  const table = readTable(`Name,Email,Class\nTest Person,a@example.test,${'a'.repeat(39)}😀b`)
  expect(readRows(table, guessAll(table)).rows[0]?.class.isWellFormed()).toBe(true)
})
